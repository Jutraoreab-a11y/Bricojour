import 'server-only'
import type Stripe from 'stripe'
import { getStripe } from './stripe'
import { createAdminClient } from './supabase/admin'
import { dispatchMission } from './matching'

/**
 * Paiement protégé, avec Stripe Connect « charges et transferts séparés » :
 *  1. Réservation : 50 € bloqués sur la carte (aucun débit), carte gardée pour la suite.
 *  2. Devis accepté sur place : débité sur le compte de Fabrico, qui garde l'argent.
 *     Le blocage sert au premier devis s'il suffit, sinon un nouveau paiement le remplace.
 *  3. Accord de versement (`released_at`) : code saisi, 48 h sans réponse, ou décision du support.
 *  4. Remboursement éventuel, puis transfert du net à l'intervenant, devis par devis.
 *
 * Les montants viennent exclusivement de la base. Chaque fonction peut être rejouée sans double débit.
 * Une mission test (code promo) suit les mêmes étapes sans jamais appeler Stripe.
 */

type Quote = {
  id: string; mission_id: string; kind: 'initial' | 'extra'; status: 'sent' | 'paid' | 'refused' | 'replaced'
  gross_amount: number; net_amount: number; stripe_payment_intent_id: string | null; stripe_charge_id: string | null
  stripe_refund_id: string | null; stripe_transfer_id: string | null
}

export type PayResult =
  | { state: 'paid' }
  | { state: 'action'; clientSecret: string }   // validation demandée par la banque
  | { state: 'card'; clientSecret: string }     // carte refusée : en saisir une autre
  | { state: 'gone' }                           // devis remplacé entre-temps

const chargeOf = (pi: Stripe.PaymentIntent) =>
  typeof pi.latest_charge === 'string' ? pi.latest_charge : pi.latest_charge?.id ?? null

/** Carte validée par la banque : lance la recherche (webhook, page de suivi ou tâche planifiée). */
export async function syncHold(missionId: string) {
  const admin = createAdminClient()
  const { data: m } = await admin.from('missions').select('status, stripe_payment_intent_id').eq('id', missionId).single()
  if (m?.status !== 'pending_payment' || !m.stripe_payment_intent_id) return
  const pi = await getStripe().paymentIntents.retrieve(m.stripe_payment_intent_id)
  if (pi.status !== 'requires_capture') return
  const { data } = await admin.from('missions').update({ status: 'searching' })
    .eq('id', missionId).eq('status', 'pending_payment').select('id')
  if (data?.length) await dispatchMission(missionId)
}

/** Encaisse un devis déjà réservé par `claim_quote`. */
export async function payQuote(quoteId: string): Promise<PayResult> {
  const admin = createAdminClient()
  const { data: q } = await admin.from('mission_quotes').select('*').eq('id', quoteId).single<Quote>()
  if (!q || q.status !== 'sent') return { state: q?.status === 'paid' ? 'paid' : 'gone' }
  const { data: m } = await admin.from('missions')
    .select('id, is_test, client_id, stripe_payment_intent_id').eq('id', q.mission_id).single()
  if (!m) return { state: 'gone' }

  if (m.is_test) {
    const { data, error } = await admin.rpc('mark_quote_paid', { p_quote_id: q.id, p_payment_intent: null, p_charge: null })
    if (error) throw error
    return { state: data ? 'paid' : 'gone' }
  }

  const stripe = getStripe()
  const link = async (id: string | null) => {
    const { error } = await admin.from('mission_quotes').update({ stripe_payment_intent_id: id }).eq('id', q.id)
    if (error) throw error
  }

  // Premier devis dans la limite du blocage : on le débite, sans nouvelle validation.
  const holdId = m.stripe_payment_intent_id as string | null
  if (q.kind === 'initial' && holdId && (!q.stripe_payment_intent_id || q.stripe_payment_intent_id === holdId)) {
    const hold = await stripe.paymentIntents.retrieve(holdId)
    if (hold.status === 'succeeded') { await link(holdId); return finalizeQuote(q.id) }
    if (hold.status === 'requires_capture' && q.gross_amount <= hold.amount_capturable) {
      await link(holdId) // avant le débit : une coupure ici reste rattrapable
      await stripe.paymentIntents.capture(holdId, { amount_to_capture: q.gross_amount })
      return finalizeQuote(q.id)
    }
    if (q.stripe_payment_intent_id) { await link(null); q.stripe_payment_intent_id = null }
  }

  let pi = q.stripe_payment_intent_id ? await stripe.paymentIntents.retrieve(q.stripe_payment_intent_id) : null
  // Paiement précédent fermé sans débit : un nouveau est créé, avec sa propre clé.
  const closed = pi?.status === 'canceled' ? pi.id : ''
  if (!pi || closed) {
    const [{ data: client }, { data: last }] = await Promise.all([
      admin.from('users').select('stripe_customer_id').eq('id', m.client_id).single(),
      admin.from('mission_quotes').select('stripe_payment_intent_id').eq('mission_id', m.id).eq('status', 'paid')
        .not('stripe_payment_intent_id', 'is', null).order('created_at', { ascending: false }).limit(1).maybeSingle(),
    ])
    // Carte déjà utilisée pour cette intervention
    const from = (last?.stripe_payment_intent_id as string | undefined) ?? holdId
    const known = from ? (await stripe.paymentIntents.retrieve(from)).payment_method : null
    const card = typeof known === 'string' ? known : known?.id
    // Créé puis confirmé en deux temps : si la réponse se perd, aucun second paiement n'est possible.
    pi = await stripe.paymentIntents.create({
      amount: q.gross_amount,
      currency: 'eur',
      customer: client?.stripe_customer_id ?? undefined,
      payment_method_types: ['card'],
      setup_future_usage: 'on_session',
      transfer_group: m.id,
      description: q.kind === 'initial' ? 'Devis Fabrico' : 'Supplément Fabrico',
      metadata: { quote_id: q.id, quote_mission: m.id },
    }, { idempotencyKey: `quote-${q.id}${closed}` })
    await link(pi.id)
    if (card && pi.status === 'requires_payment_method') {
      try {
        pi = await stripe.paymentIntents.confirm(pi.id, { payment_method: card, use_stripe_sdk: true })
      } catch {
        pi = await stripe.paymentIntents.retrieve(pi.id) // refus de la banque : autre carte
      }
    }
  }

  if (pi.status === 'succeeded') return finalizeQuote(q.id)
  if (pi.status === 'requires_action' && pi.client_secret) return { state: 'action', clientSecret: pi.client_secret }
  await admin.from('mission_quotes').update({ paying_at: null }).eq('id', q.id).eq('status', 'sent')
  if (pi.status === 'requires_payment_method' && pi.client_secret) return { state: 'card', clientSecret: pi.client_secret }
  throw new Error(`Paiement du devis impossible (${pi.status})`)
}

/** Vérifie auprès de Stripe qu'un devis est payé, et l'enregistre. Rend l'argent si le devis n'est plus valable. */
export async function finalizeQuote(quoteId: string): Promise<PayResult> {
  const admin = createAdminClient()
  const { data: q } = await admin.from('mission_quotes').select('*').eq('id', quoteId).single<Quote>()
  if (!q) return { state: 'gone' }
  if (q.status === 'paid') return { state: 'paid' }
  if (!q.stripe_payment_intent_id) return { state: 'gone' }

  const stripe = getStripe()
  const pi = await stripe.paymentIntents.retrieve(q.stripe_payment_intent_id)
  if (pi.status !== 'succeeded') {
    if (pi.status === 'requires_action' && pi.client_secret) return { state: 'action', clientSecret: pi.client_secret }
    if (pi.status === 'requires_payment_method' && pi.client_secret) return { state: 'card', clientSecret: pi.client_secret }
    return { state: 'gone' }
  }
  if (pi.amount_received !== q.gross_amount) throw new Error(`Montant reçu (${pi.amount_received}) différent du devis (${q.gross_amount})`)

  const { data: ok, error } = await admin.rpc('mark_quote_paid', { p_quote_id: q.id, p_payment_intent: pi.id, p_charge: chargeOf(pi) })
  if (error) throw error
  if (!ok) {
    await stripe.refunds.create({ payment_intent: pi.id, metadata: { quote_id: q.id } }, { idempotencyKey: `void-${q.id}` })
    return { state: 'gone' }
  }
  if (q.kind === 'initial') {
    const { data: m } = await admin.from('missions').select('stripe_payment_intent_id').eq('id', q.mission_id).single()
    if (m?.stripe_payment_intent_id !== pi.id) await releasePayment(m?.stripe_payment_intent_id ?? null)
  }
  return { state: 'paid' }
}

/**
 * Avant de changer, refuser ou retirer un devis : ferme son paiement en cours.
 * Renvoie false si le client vient de payer (le devis est alors enregistré comme payé).
 */
export async function closeQuotePayment(missionId: string) {
  const admin = createAdminClient()
  const { data: q } = await admin.from('mission_quotes').select('id, stripe_payment_intent_id, missions(stripe_payment_intent_id)')
    .eq('mission_id', missionId).eq('status', 'sent').not('stripe_payment_intent_id', 'is', null).maybeSingle()
  if (!q) return true
  const stripe = getStripe()
  const id = q.stripe_payment_intent_id as string
  const pi = await stripe.paymentIntents.retrieve(id)
  if (pi.status === 'succeeded') { await finalizeQuote(q.id); return false }
  const holdId = (q.missions as unknown as { stripe_payment_intent_id: string | null } | null)?.stripe_payment_intent_id
  if (id === holdId) await admin.from('mission_quotes').update({ stripe_payment_intent_id: null }).eq('id', q.id)
  else if (pi.status !== 'canceled') await stripe.paymentIntents.cancel(id)
  return true
}

/** Rembourse et verse selon l'accord donné. */
export async function settleMission(missionId: string) {
  const admin = createAdminClient()
  const { data: t } = await admin
    .from('transactions')
    .select('*, provider:users!transactions_provider_id_fkey(stripe_account_id)')
    .eq('mission_id', missionId)
    .maybeSingle()
  if (!t?.released_at || ['transferred', 'refunded'].includes(t.status)) return

  const now = () => new Date().toISOString()
  const save = async (values: Record<string, unknown>) => {
    const { error } = await admin.from('transactions').update({ failure_reason: null, ...values }).eq('id', t.id)
    if (error) throw error
  }
  const fail = async (reason: string) => {
    await admin.from('transactions').update({ status: 'failed', failure_reason: reason.slice(0, 500) }).eq('id', t.id)
    throw new Error(reason)
  }
  const payout = (t.payout_amount ?? t.net_provider_payout) as number

  if (t.is_test) {
    return save({
      status: payout ? 'transferred' : 'refunded',
      refunded_at: t.refund_amount ? now() : null,
      transferred_at: payout ? now() : null,
    })
  }

  const { data } = await admin.from('mission_quotes').select('*').eq('mission_id', missionId).eq('status', 'paid').order('created_at')
  const quotes = (data ?? []) as Quote[]
  if (!quotes.length) return fail('Aucun devis payé')

  // Répartit un total sur les devis, au centime près (le dernier prend le reste).
  const spread = (total: number, whole: number, part: (q: Quote) => number) => {
    let left = total
    return quotes.map((q, i) => {
      const share = i === quotes.length - 1 ? left : Math.min(left, Math.floor((total * part(q)) / whole))
      left -= share
      return share
    })
  }
  const stripe = getStripe()

  const refunds = spread(t.refund_amount, t.gross_amount, (q) => q.gross_amount)
  for (const [i, q] of quotes.entries()) {
    if (!refunds[i] || q.stripe_refund_id) continue
    const refund = await stripe.refunds.create(
      { payment_intent: q.stripe_payment_intent_id!, amount: Math.min(refunds[i], q.gross_amount), metadata: { mission_id: missionId } },
      { idempotencyKey: `refund-${q.id}` },
    )
    if (refund.status === 'failed' || refund.status === 'canceled') return fail(`Remboursement refusé (${refund.status})`)
    const { error } = await admin.from('mission_quotes').update({ stripe_refund_id: refund.id }).eq('id', q.id)
    if (error) throw error
    await save({ stripe_refund_id: refund.id })
  }
  if (t.refund_amount > 0 && !t.refunded_at) await save({ refunded_at: now() })
  if (payout === 0) return save({ status: 'refunded' })

  const destination = (t.provider as { stripe_account_id: string | null } | null)?.stripe_account_id
  if (!destination) return fail('Compte de versement de l’intervenant manquant')

  const payouts = spread(payout, t.net_provider_payout, (q) => q.net_amount)
  let lastTransfer = t.stripe_transfer_id as string | null
  // Stripe rejoue un refus tant que la clé est la même : elle change après un refus certain,
  // jamais après une coupure réseau (le versement a pu partir).
  const refusal = /^Versement refusé \[(\d+)\]/.exec(t.failure_reason ?? '')?.[1]
  for (const [i, q] of quotes.entries()) {
    if (!payouts[i] || q.stripe_transfer_id) continue
    let transfer: Stripe.Transfer
    try {
      transfer = await stripe.transfers.create(
        {
          amount: payouts[i],
          currency: t.currency,
          destination,
          source_transaction: q.stripe_charge_id ?? undefined,
          transfer_group: missionId,
          description: 'Mission Fabrico',
          metadata: { mission_id: missionId, quote_id: q.id },
        },
        { idempotencyKey: `transfer-${q.id}${refusal ? `-${refusal}` : ''}` },
      )
    } catch (e) {
      const certain = (e as { type?: string }).type === 'StripeInvalidRequestError'
      const mark = certain ? String(Date.now()) : refusal
      return fail(`Versement refusé ${mark ? `[${mark}] ` : ''}: ${e instanceof Error ? e.message : 'inconnu'}`)
    }
    const { error } = await admin.from('mission_quotes').update({ stripe_transfer_id: transfer.id }).eq('id', q.id)
    if (error) throw error
    lastTransfer = transfer.id
  }
  await save({ status: 'transferred', stripe_transfer_id: lastTransfer, transferred_at: now() })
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
