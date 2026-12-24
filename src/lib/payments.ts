import 'server-only'
import type Stripe from 'stripe'
import { getStripe } from './stripe'
import { createAdminClient } from './supabase/admin'
import { logError } from './http'

/**
 * Paiement après les travaux, avec Stripe Connect « charges et transferts séparés » :
 *  1. Demande : gratuite, aucune carte.
 *  2. Devis (ou supplément) accepté sur place : le montant est réservé sur la carte, sans débit.
 *  3. Accord (`released_at`) : code saisi, 48 h sans réponse, ou décision du support.
 *  4. Débit de ce qui est dû, puis transfert du net à l'intervenant, devis par devis.
 *     Ce qui n'est pas dû n'est jamais débité.
 * Une réservation de carte expire au bout de 7 jours : `captureExpiring` débite avant, et
 * Fabrico garde l'argent jusqu'à l'accord. C'est le seul cas où un remboursement est nécessaire.
 *
 * Les montants viennent exclusivement de la base. Chaque fonction peut être rejouée sans double débit.
 * Une mission test (code promo) suit les mêmes étapes sans jamais appeler Stripe.
 */

type Quote = {
  id: string; mission_id: string; kind: 'initial' | 'extra'; status: 'sent' | 'paid' | 'refused' | 'replaced'
  gross_amount: number; net_amount: number; captured_amount: number | null; stripe_payment_intent_id: string | null; stripe_charge_id: string | null
  stripe_refund_id: string | null; stripe_transfer_id: string | null
}

export type PayResult =
  | { state: 'paid' }
  | { state: 'action'; clientSecret: string }   // validation demandée par la banque
  | { state: 'card'; clientSecret: string; refused?: boolean } // carte à saisir (refused : la précédente est refusée)
  | { state: 'gone' }                           // devis remplacé entre-temps

const chargeOf = (pi: Stripe.PaymentIntent) =>
  typeof pi.latest_charge === 'string' ? pi.latest_charge : pi.latest_charge?.id ?? null

/** Client Stripe, créé au premier devis accepté. */
async function customerOf(clientId: string) {
  const admin = createAdminClient()
  const { data: u } = await admin.from('users').select('stripe_customer_id, full_name').eq('id', clientId).single()
  if (u?.stripe_customer_id) return u.stripe_customer_id as string
  const { data } = await admin.auth.admin.getUserById(clientId)
  const c = await getStripe().customers.create(
    { email: data.user?.email, name: u?.full_name ?? undefined, metadata: { user_id: clientId } },
    { idempotencyKey: `customer-${clientId}` },
  )
  const { error } = await admin.from('users').update({ stripe_customer_id: c.id }).eq('id', clientId)
  if (error) throw error
  return c.id
}

/** Réserve sur la carte le montant d'un devis retenu par `claim_quote`. Aucun débit. */
export async function payQuote(quoteId: string): Promise<PayResult> {
  const admin = createAdminClient()
  const { data: q } = await admin.from('mission_quotes').select('*').eq('id', quoteId).single<Quote>()
  if (!q || q.status !== 'sent') return { state: q?.status === 'paid' ? 'paid' : 'gone' }
  const { data: m } = await admin.from('missions')
    .select('id, is_test, client_id').eq('id', q.mission_id).single()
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

  let refused = false
  let pi = q.stripe_payment_intent_id ? await stripe.paymentIntents.retrieve(q.stripe_payment_intent_id) : null
  // Paiement précédent fermé sans débit : un nouveau est créé, avec sa propre clé.
  const closed = pi?.status === 'canceled' ? pi.id : ''
  if (!pi || closed) {
    const { data: last } = await admin.from('mission_quotes').select('stripe_payment_intent_id').eq('mission_id', m.id)
      .eq('status', 'paid').not('stripe_payment_intent_id', 'is', null).order('created_at', { ascending: false }).limit(1).maybeSingle()
    // Supplément : carte déjà utilisée pour cette intervention
    const known = last?.stripe_payment_intent_id
      ? (await stripe.paymentIntents.retrieve(last.stripe_payment_intent_id as string)).payment_method : null
    const card = typeof known === 'string' ? known : known?.id
    // Créé puis confirmé en deux temps : si la réponse se perd, aucun second paiement n'est possible.
    pi = await stripe.paymentIntents.create({
      amount: q.gross_amount,
      currency: 'eur',
      customer: await customerOf(m.client_id),
      capture_method: 'manual', // réservé maintenant, débité après les travaux
      payment_method_types: ['card'],
      setup_future_usage: 'on_session',
      transfer_group: m.id,
      description: q.kind === 'initial' ? 'Devis Fabrico' : 'Supplément Fabrico',
      metadata: { quote_id: q.id, quote_mission: m.id },
    }, { idempotencyKey: `accept-${q.id}${closed}` })
    await link(pi.id)
    if (card && pi.status === 'requires_payment_method') {
      try {
        pi = await stripe.paymentIntents.confirm(pi.id, { payment_method: card, use_stripe_sdk: true })
      } catch {
        refused = true
        pi = await stripe.paymentIntents.retrieve(pi.id) // refus de la banque : autre carte
      }
    }
  }

  if (pi.status === 'requires_capture') return finalizeQuote(q.id)
  if (pi.status === 'requires_action' && pi.client_secret) return { state: 'action', clientSecret: pi.client_secret }
  await admin.from('mission_quotes').update({ paying_at: null }).eq('id', q.id).eq('status', 'sent')
  if (pi.status === 'requires_payment_method' && pi.client_secret) return { state: 'card', clientSecret: pi.client_secret, refused }
  throw new Error(`Réservation du devis impossible (${pi.status})`)
}

/** Vérifie auprès de Stripe que le montant d'un devis est réservé, et l'enregistre. Libère la carte si le devis n'est plus valable. */
export async function finalizeQuote(quoteId: string): Promise<PayResult> {
  const admin = createAdminClient()
  const { data: q } = await admin.from('mission_quotes').select('*').eq('id', quoteId).single<Quote>()
  if (!q) return { state: 'gone' }
  if (q.status === 'paid') return { state: 'paid' }
  if (!q.stripe_payment_intent_id) return { state: 'gone' }

  const stripe = getStripe()
  const pi = await stripe.paymentIntents.retrieve(q.stripe_payment_intent_id)
  if (pi.status !== 'requires_capture') {
    if (pi.status === 'requires_action' && pi.client_secret) return { state: 'action', clientSecret: pi.client_secret }
    if (pi.status === 'requires_payment_method' && pi.client_secret) return { state: 'card', clientSecret: pi.client_secret, refused: true }
    return { state: 'gone' }
  }
  if (pi.amount_capturable !== q.gross_amount) throw new Error(`Montant réservé (${pi.amount_capturable}) différent du devis (${q.gross_amount})`)

  const { data: ok, error } = await admin.rpc('mark_quote_paid', { p_quote_id: q.id, p_payment_intent: pi.id, p_charge: chargeOf(pi) })
  if (error) throw error
  if (!ok) { await stripe.paymentIntents.cancel(pi.id); return { state: 'gone' } }
  return { state: 'paid' }
}

/**
 * Avant de changer, refuser ou retirer un devis : ferme sa réservation en cours.
 * Renvoie false si le client vient d'accepter (le devis est alors enregistré comme accepté).
 */
export async function closeQuotePayment(missionId: string) {
  const { data: q } = await createAdminClient().from('mission_quotes').select('id, stripe_payment_intent_id')
    .eq('mission_id', missionId).eq('status', 'sent').not('stripe_payment_intent_id', 'is', null).maybeSingle()
  if (!q) return true
  const stripe = getStripe()
  const pi = await stripe.paymentIntents.retrieve(q.stripe_payment_intent_id as string)
  if (pi.status === 'requires_capture') return (await finalizeQuote(q.id)).state !== 'paid'
  if (pi.status !== 'canceled') await stripe.paymentIntents.cancel(pi.id)
  return true
}

/** Débite un devis garanti, en tout ou en partie. Le reste de la réservation est libéré par Stripe. */
async function captureQuote(q: Quote, amount: number) {
  const stripe = getStripe()
  let pi = await stripe.paymentIntents.retrieve(q.stripe_payment_intent_id!)
  if (pi.status === 'requires_capture') {
    pi = amount > 0
      ? await stripe.paymentIntents.capture(pi.id, { amount_to_capture: amount }, { idempotencyKey: `capture-${q.id}-${amount}` })
      : await stripe.paymentIntents.cancel(pi.id)
  }
  if (pi.status !== 'succeeded' && !(pi.status === 'canceled' && amount === 0)) {
    throw new Error(`Débit impossible (${pi.status}) : la réservation de la carte a expiré ou a été annulée`)
  }
  q.captured_amount = pi.status === 'succeeded' ? pi.amount_received : 0
  q.stripe_charge_id = chargeOf(pi) ?? q.stripe_charge_id
  const { error } = await createAdminClient().from('mission_quotes')
    .update({ captured_amount: q.captured_amount, stripe_charge_id: q.stripe_charge_id }).eq('id', q.id)
  if (error) throw error
}

/** Avant l'expiration d'une réservation (7 jours), débite et garde l'argent, par exemple pendant un litige. */
export async function captureExpiring() {
  const admin = createAdminClient()
  const { data } = await admin.from('mission_quotes').select('*, missions!inner(is_test, status)')
    .eq('status', 'paid').is('captured_amount', null).eq('missions.is_test', false)
    .in('missions.status', ['in_progress', 'awaiting_validation', 'disputed'])
    .lt('answered_at', new Date(Date.now() - 6 * 24 * 3600_000).toISOString())
  for (const q of (data ?? []) as Quote[]) {
    try {
      await captureQuote(q, q.gross_amount)
      await admin.from('transactions').update({ status: 'captured', captured_at: new Date().toISOString() })
        .eq('mission_id', q.mission_id).eq('status', 'pending_capture')
    } catch (e) { logError(`débit ${q.id}`, e) }
  }
}

/** Débite ce qui est dû, rend le reste, puis verse l'intervenant, selon l'accord donné. */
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
  if (!quotes.length) return fail('Aucun devis accepté')

  const stripe = getStripe()

  // Dû par le client : le premier devis d'abord, puis les suppléments.
  let owed = t.gross_amount - t.refund_amount
  for (const q of quotes) {
    let due = Math.min(owed, q.gross_amount)
    owed -= due
    if (due < 50) due = 0 // sous le minimum de Stripe : offert au client, pris sur la marge
    if (q.captured_amount === null) {
      try { await captureQuote(q, due) } catch (e) { return fail(e instanceof Error ? e.message : 'Débit impossible') }
    }
    const back = q.captured_amount! - due
    if (back > 0 && !q.stripe_refund_id) {
      const refund = await stripe.refunds.create(
        { payment_intent: q.stripe_payment_intent_id!, amount: back, metadata: { mission_id: missionId } },
        { idempotencyKey: `refund-${q.id}` },
      )
      if (refund.status === 'failed' || refund.status === 'canceled') return fail(`Remboursement refusé (${refund.status})`)
      const { error } = await admin.from('mission_quotes').update({ stripe_refund_id: refund.id }).eq('id', q.id)
      if (error) throw error
      await save({ stripe_refund_id: refund.id, refunded_at: now() })
    }
    q.captured_amount = due // somme réellement disponible pour l'intervenant
  }
  if (!t.captured_at && quotes.some((q) => q.captured_amount)) await save({ status: 'captured', captured_at: now() })
  if (payout === 0) return save({ status: 'refunded' })

  const destination = (t.provider as { stripe_account_id: string | null } | null)?.stripe_account_id
  if (!destination) return fail('Compte de versement de l’intervenant manquant')

  // Un versement ne peut pas dépasser le débit auquel il est rattaché.
  let left = payout
  const payouts = quotes.map((q) => { const x = Math.min(left, q.captured_amount ?? 0); left -= x; return x })
  if (left > 0) return fail('Débit insuffisant pour verser l’intervenant')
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

/** Libère le blocage d'une ancienne réservation (avant le paiement après travaux). */
export async function releasePayment(paymentIntentId: string | null) {
  if (!paymentIntentId) return
  try {
    await getStripe().paymentIntents.cancel(paymentIntentId)
  } catch {
    // Déjà annulé ou capturé : rien à faire.
  }
}
