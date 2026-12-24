'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Elements, PaymentElement, useElements, useStripe } from '@stripe/react-stripe-js'
import SignedImage from '@/components/SignedImage'
import SwipeToConfirm from '@/components/SwipeToConfirm'
import { missionAction } from '@/components/ActionButton'
import { CLIENT_FEE_LABEL } from '@/lib/config'
import { formatEuros, formatHours } from '@/lib/money'
import { stripeAppearance, stripePromise } from '@/lib/stripe-client'
import type { ClientQuote, Expense } from '@/lib/types'

/** Détail d'un devis côté client. */
export function QuoteLines({ quote: q, materials, rateCents }: { quote: ClientQuote; materials: Expense[]; rateCents: number }) {
  return (
    <dl className="space-y-3 text-sm">
      {q.labor_amount > 0 && (
        <>
          <div className="flex justify-between gap-4"><dt className="text-mute">Main-d’œuvre : {formatHours(Number(q.hours))} à {formatEuros(rateCents)}/h</dt><dd className="font-semibold">{formatEuros(q.labor_amount)}</dd></div>
          <div className="flex justify-between gap-4"><dt className="text-mute">{CLIENT_FEE_LABEL} (10 %)</dt><dd className="font-semibold">{formatEuros(q.platform_fee_client)}</dd></div>
        </>
      )}
      {q.discount_amount > 0 && <div className="flex justify-between gap-4 text-ok"><dt>Réduction fidélité (−10 %)</dt><dd className="font-semibold">− {formatEuros(q.discount_amount)}</dd></div>}
      {materials.map((e) => (
        <div key={e.id} className="flex items-center justify-between gap-3">
          <dt className="flex min-w-0 items-center gap-3 text-mute">
            {e.photo_path && <SignedImage bucket="material-receipts" path={e.photo_path} alt={`Photo : ${e.label}`} className="h-12 w-12 shrink-0 rounded-[10px]" />}
            <span className="break-words">{e.label}</span>
          </dt>
          <dd className="shrink-0 font-semibold">{formatEuros(e.amount_cents)}</dd>
        </div>
      ))}
    </dl>
  )
}

/** Devis à accepter : un glissement paie, sauf si la banque demande une validation ou une autre carte. */
export default function QuotePayment({ missionId, quote: q, materials, rateCents, isTest }: {
  missionId: string; quote: ClientQuote; materials: Expense[]; rateCents: number; isTest: boolean
}) {
  const router = useRouter()
  const [error, setError] = useState('')
  const [card, setCard] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function check() {
    const r = await missionAction(missionId, 'check_quote', { quoteId: q.id })
    if (r.ok && r.state === 'paid') { router.refresh(); return true }
    if (r.state === 'card' && r.clientSecret) setCard(r.clientSecret)
    setError(r.message ?? 'Votre banque n’a pas validé la carte. Réessayez ou changez de carte.')
    return false
  }

  async function pay() {
    setError('')
    const r = await missionAction(missionId, 'pay_quote', { quoteId: q.id })
    if (!r.ok) { setError(r.message ?? 'Devis non accepté. Réessayez.'); router.refresh(); return false }
    if (r.state === 'paid') { router.refresh(); return true }
    if (r.state === 'action' && r.clientSecret) {
      const stripe = await stripePromise
      if (!stripe) { setError('Paiement indisponible. Rechargez la page.'); return false }
      await stripe.handleNextAction({ clientSecret: r.clientSecret }) // validation sur le téléphone
      return check()
    }
    if (r.state === 'card' && r.clientSecret) {
      setCard(r.clientSecret)
      if (r.refused) setError('Votre carte n’a pas été acceptée. Utilisez-en une autre ci-dessous.')
    }
    return false
  }

  return (
    <section className="mt-6">
      <h2 className="text-xl font-bold">{q.kind === 'initial' ? 'Votre devis' : 'Supplément proposé'}</h2>
      <p className="mt-1 text-sm text-mute">
        {q.kind === 'initial'
          ? 'Vérifiez avec votre intervenant avant qu’il commence. Le montant est réservé sur votre carte, et débité seulement après les travaux.'
          : 'Votre intervenant a besoin de plus de temps ou de matériel. Rien n’est ajouté sans votre accord, ni débité avant la fin.'}
      </p>
      <div className="sheet mt-3">
        <QuoteLines quote={q} materials={materials} rateCents={rateCents} />
        {q.note && <p className="mt-4 whitespace-pre-line border-t border-line pt-3 text-sm">« {q.note} »</p>}
        {isTest && <div className="mt-3 flex justify-between gap-4 text-sm text-plaster"><span>Code de test (−100 %)</span><span className="font-semibold">− {formatEuros(q.gross_amount)}</span></div>}
        <div className="mt-4 flex items-end justify-between gap-4 border-t border-line pt-4">
          <span className="font-bold">À payer après les travaux</span>
          <span className="display whitespace-nowrap text-3xl text-hiviz">{formatEuros(isTest ? 0 : q.gross_amount)}</span>
        </div>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {card ? (
        <div className="mt-4">
          <p className="mb-3 text-sm"><strong>Votre carte garantit le devis.</strong> Aucun débit maintenant : il a lieu après les travaux. Fabrico la garde le temps de cette intervention, pour un éventuel supplément que vous accepteriez.</p>
          <Elements stripe={stripePromise} options={{ clientSecret: card, locale: 'fr', appearance: stripeAppearance }}>
            <OtherCard label={`Réserver ${formatEuros(q.gross_amount)} sur ma carte`} onPaid={check} onError={setError} />
          </Elements>
        </div>
      ) : (
        <div className="mt-4"><SwipeToConfirm label={'Glissez pour accepter le devis'} onConfirm={pay} /></div>
      )}
      <button className="btn-ghost mt-3" disabled={busy} onClick={async () => {
        setBusy(true); setError('')
        const r = await missionAction(missionId, 'refuse_quote', { quoteId: q.id })
        setBusy(false)
        if (!r.ok) setError(r.message ?? 'Refus non enregistré.')
        router.refresh()
      }}>{q.kind === 'initial' ? 'Refuser ce devis' : 'Refuser le supplément'}</button>
    </section>
  )
}

function OtherCard({ label, onPaid, onError }: { label: string; onPaid: () => Promise<boolean>; onError: (m: string) => void }) {
  const stripe = useStripe()
  const elements = useElements()
  const [busy, setBusy] = useState(false)
  return (
    <form onSubmit={async (e) => {
      e.preventDefault()
      if (!stripe || !elements) return
      setBusy(true); onError('')
      const { error } = await stripe.confirmPayment({ elements, redirect: 'if_required', confirmParams: { return_url: window.location.href } })
      if (error) onError(error.message ?? 'Carte refusée.')
      else await onPaid()
      setBusy(false)
    }}>
      <PaymentElement />
      <button className="btn-primary mt-5" disabled={!stripe || busy}>{busy ? 'Vérification…' : label}</button>
    </form>
  )
}
