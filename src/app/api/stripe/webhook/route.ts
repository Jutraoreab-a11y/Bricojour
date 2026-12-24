import type Stripe from 'stripe'
import { getStripe, syncConnectAccount } from '@/lib/stripe'
import { finalizeQuote } from '@/lib/payments'
import { json } from '@/lib/http'

/**
 * Un seul endpoint pour deux abonnements Stripe :
 *  - "Votre compte" (paiements)        → STRIPE_WEBHOOK_SECRET
 *  - "Comptes connectés" (KYC Connect) → STRIPE_CONNECT_WEBHOOK_SECRET
 */
export async function POST(req: Request) {
  const sig = req.headers.get('stripe-signature')
  const raw = await req.text()
  if (!sig) return json({ error: 'signature manquante' }, 400)

  let event: Stripe.Event | null = null
  for (const secret of [process.env.STRIPE_WEBHOOK_SECRET, process.env.STRIPE_CONNECT_WEBHOOK_SECRET]) {
    if (!secret) continue
    try { event = getStripe().webhooks.constructEvent(raw, sig, secret); break } catch { /* essai suivant */ }
  }
  if (!event) return json({ error: 'signature invalide' }, 400)

  switch (event.type) {
    case 'payment_intent.amount_capturable_updated': {
      // Devis accepté et garanti, même si le client a fermé la page pendant la validation bancaire.
      const pi = event.data.object as Stripe.PaymentIntent
      if (pi.metadata.quote_id) await finalizeQuote(pi.metadata.quote_id)
      break
    }
    case 'account.updated': {
      await syncConnectAccount(event.data.object as Stripe.Account)
      break
    }
  }
  return json({ received: true })
}
