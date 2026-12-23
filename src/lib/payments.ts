import 'server-only'
import { getStripe } from './stripe'
import { createAdminClient } from './supabase/admin'

/**
 * Paiement protégé (principe Vinted), avec Stripe Connect « charges et transferts séparés » :
 *  1. Réservation : la carte du client est bloquée (aucun débit).
 *  2. Fin d'intervention : le montant réel est encaissé sur le compte de paiement de Fabrico, et gardé.
 *  3. Accord de versement (`released_at`) : le client confirme, 48 h passent sans signalement, ou le support tranche.
 *  4. Remboursement éventuel du client, puis transfert du net à l'intervenant.
 *     La commission (frais client + commission intervenant) reste sur le compte de Fabrico.
 *
 * L'intervenant n'est pas connu quand la carte est bloquée : pas de « destination charge » possible.
 * Les montants viennent exclusivement de la table `transactions`, écrite en base.
 * Idempotent : la tâche planifiée peut rejouer cette fonction à tout moment.
 */
export async function settleMission(missionId: string) {
  const admin = createAdminClient()
  const { data: t } = await admin
    .from('transactions')
    .select('*, provider:users!transactions_provider_id_fkey(stripe_account_id)')
    .eq('mission_id', missionId)
    .single()
  if (!t || ['transferred', 'refunded'].includes(t.status) || !t.stripe_payment_intent_id) return
  if (t.status === 'captured' && !t.released_at) return

  const save = async (values: Record<string, unknown>) => {
    const { error } = await admin.from('transactions').update({ failure_reason: null, ...values }).eq('id', t.id)
    if (error) throw error
  }
  const fail = async (reason: string) => {
    await admin.from('transactions').update({ status: 'failed', failure_reason: reason.slice(0, 500) }).eq('id', t.id)
    throw new Error(reason)
  }

  const stripe = getStripe()
  let chargeId = t.stripe_charge_id as string | null

  // 1. Encaissement
  if (t.status !== 'captured') {
    let pi = await stripe.paymentIntents.retrieve(t.stripe_payment_intent_id)
    // Sans clé d'idempotence : Stripe rejouerait un échec passager, et une double capture est impossible.
    if (pi.status === 'requires_capture') {
      pi = await stripe.paymentIntents.capture(pi.id, { amount_to_capture: t.gross_amount })
    }
    if (pi.status !== 'succeeded') return fail(`Paiement non capturé (${pi.status})`)
    if (pi.amount_received !== t.gross_amount) {
      return fail(`Montant capturé (${pi.amount_received}) différent du montant attendu (${t.gross_amount})`)
    }
    chargeId = typeof pi.latest_charge === 'string' ? pi.latest_charge : pi.latest_charge?.id ?? null
    await save({ status: 'captured', stripe_charge_id: chargeId, captured_at: t.captured_at ?? new Date().toISOString() })
  }

  // L'argent reste gardé tant que personne n'a donné l'accord de versement.
  // Relu en base : le client a pu confirmer pendant l'encaissement.
  const { data: fresh } = await admin.from('transactions')
    .select('released_at, refund_amount, payout_amount, refunded_at').eq('id', t.id).single()
  if (!fresh?.released_at) return

  // 2. Remboursement décidé par le support
  if (fresh.refund_amount > 0 && !fresh.refunded_at) {
    const refund = await stripe.refunds.create(
      { payment_intent: t.stripe_payment_intent_id, amount: fresh.refund_amount, metadata: { mission_id: missionId } },
      { idempotencyKey: `refund-${missionId}` },
    )
    if (refund.status === 'failed' || refund.status === 'canceled') return fail(`Remboursement refusé (${refund.status})`)
    await save({ refunded_at: new Date().toISOString(), stripe_refund_id: refund.id })
  }

  // 3. Versement du net à l'intervenant
  const payout = fresh.payout_amount ?? t.net_provider_payout
  if (payout === 0) return save({ status: 'refunded' })

  const destination = (t.provider as { stripe_account_id: string | null } | null)?.stripe_account_id
  if (!destination) return fail('Compte de versement de l’intervenant manquant')

  const transfer = await stripe.transfers.create(
    {
      amount: payout,
      currency: t.currency,
      destination,
      source_transaction: chargeId ?? undefined,
      transfer_group: missionId,
      description: 'Mission Fabrico',
      metadata: {
        mission_id: missionId,
        labor_amount: String(t.labor_amount),
        platform_fee_provider: String(t.platform_fee_provider),
        materials_reimbursement: String(t.materials_reimbursement),
      },
    },
    { idempotencyKey: `transfer-${missionId}` },
  )
  await save({ status: 'transferred', stripe_transfer_id: transfer.id, transferred_at: new Date().toISOString() })
  await admin.from('missions').update({ stripe_transfer_id: transfer.id }).eq('id', missionId)
}

/** Libère l'empreinte bancaire d'une mission annulée. */
export async function releasePayment(paymentIntentId: string | null) {
  if (!paymentIntentId) return
  try {
    await getStripe().paymentIntents.cancel(paymentIntentId)
  } catch {
    // Déjà annulé ou capturé : rien à faire.
  }
}
