'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Elements, PaymentElement, useElements, useStripe } from '@stripe/react-stripe-js'
import AddressInput, { type Address } from '@/components/AddressInput'
import PhotoPicker from '@/components/PhotoPicker'
import { CLIENT_FEE_LABEL, HOLD_CENTS, LOYALTY } from '@/lib/config'
import { clientPrice, formatEuros, formatHours, loyaltyDiscount } from '@/lib/money'
import { SLOT_LABEL } from '@/lib/status'
import { stripeAppearance, stripePromise } from '@/lib/stripe-client'
import type { Category } from '@/lib/types'

type Slot = keyof typeof SLOT_LABEL
const DRAFT_KEY = 'fabrico-booking-draft'
type Draft = { categoryId: number; title: string; description: string; hours: number; slot: Slot; address: Address }
const STEPS = ['Type de travaux', 'Le problème', 'Adresse', 'Votre carte']

/** Demandes courantes, pour ne pas partir d'une page blanche. */
const IDEAS: Record<string, string[]> = {
  'plomberie-surface': ['Robinet qui goutte', 'Fuite sous l’évier', 'Siphon bouché'],
  'fixation-montage': ['Meuble à monter', 'Étagère à fixer', 'Support TV à poser'],
  'electricite-cosmetique': ['Luminaire à changer', 'Prise à remplacer', 'Interrupteur à remplacer'],
  'sols-parquet': ['Lame de parquet décollée', 'Plinthe à recoller'],
}

export default function BookingFlow({ categories, initialSlug, initialHours, resume, insured, open, loyaltyPoints, promoEnabled }: {
  categories: Category[]
  initialSlug?: string
  initialHours?: number
  resume?: boolean
  insured: boolean
  open: boolean
  loyaltyPoints: number | null
  promoEnabled: boolean
}) {
  const initial = categories.find((c) => c.slug === initialSlug)
  const [step, setStep] = useState(initial ? 1 : 0)
  const [categoryId, setCategoryId] = useState<number | null>(initial?.id ?? null)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [photos, setPhotos] = useState<string[]>([])
  const [hours, setHours] = useState(() => {
    // Durée choisie dans le calculateur, ramenée aux demi-heures permises par la catégorie.
    if (!initial) return 1
    const h = Math.round((initialHours ?? 1) * 2) / 2
    return Math.min(Math.max(h, Number(initial.min_billed_hours)), Number(initial.max_hours))
  })
  const [slot, setSlot] = useState<Slot>('asap')
  const [address, setAddress] = useState<Address | null>(null)
  const [payment, setPayment] = useState<{ missionId: string; clientSecret: string; amount: number } | null>(null)
  const router = useRouter()
  const [promo, setPromo] = useState('')
  const [promoOpen, setPromoOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  // Un créneau déjà passé n'est plus proposé (heure de Paris).
  const parisHour = Number(new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Paris' }).format(new Date()).replace(/\D/g, ''))
  const slots = (Object.keys(SLOT_LABEL) as Slot[]).filter((s) => (s === 'morning' ? parisHour < 12 : s === 'afternoon' ? parisHour < 18 : true))
  const chosenSlot: Slot = slots.includes(slot) ? slot : 'asap'
  const [accepted, setAccepted] = useState(false)
  const [needsLogin, setNeedsLogin] = useState(false)
  const canUseLoyalty = (loyaltyPoints ?? 0) >= LOYALTY.threshold
  const [useLoyalty, setUseLoyalty] = useState(canUseLoyalty)

  // Retour après connexion : on reprend la demande là où elle s'était arrêtée.
  useEffect(() => {
    if (!resume) return
    try {
      const raw = sessionStorage.getItem(DRAFT_KEY)
      if (!raw) return
      const d = JSON.parse(raw) as Draft
      sessionStorage.removeItem(DRAFT_KEY)
      if (!categories.some((c) => c.id === d.categoryId)) return
      setCategoryId(d.categoryId); setTitle(d.title); setDescription(d.description)
      setHours(d.hours); setSlot(d.slot); setAddress(d.address); setStep(3)
    } catch { /* brouillon illisible ou stockage indisponible : on repart de zéro */ }
  }, [resume, categories])

  const category = categories.find((c) => c.id === categoryId)
  const estimate = category ? clientPrice(category.hourly_rate_cents, hours) : null
  const discount = estimate && canUseLoyalty && useLoyalty ? loyaltyDiscount(estimate.labor, estimate.serviceFee) : 0
  const hourOptions = useMemo(() => {
    const o: number[] = []
    if (category) for (let h = Number(category.min_billed_hours); h <= Number(category.max_hours); h += 0.5) o.push(h)
    return o
  }, [category])

  async function createMission() {
    if (!category || !address) return
    if (!accepted) { setError('Cochez la case pour accepter les conditions et l’intervention le jour même.'); return }
    setBusy(true); setError('')
    const res = await fetch('/api/missions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        categoryId: category.id, title, description, photoPaths: photos,
        estimatedHours: hours, slot: chosenSlot, address: address.label, lat: address.lat, lng: address.lng, acceptTerms: accepted,
        useLoyalty: canUseLoyalty && useLoyalty, promoCode: promo.trim(),
      }),
    })
    const data = await res.json().catch(() => ({}))
    setBusy(false)
    if (res.status === 401) {
      try {
        const draft: Draft = { categoryId: category.id, title, description, hours, slot, address }
        sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft))
      } catch { /* stockage indisponible : la demande sera à ressaisir */ }
      setNeedsLogin(true)
      return
    }
    if (!res.ok) { setError(data.message ?? 'La demande n’a pas pu être créée. Réessayez.'); return }
    if (data.test) { router.push(`/missions/${data.missionId}`); return }
    setPayment(data)
  }

  return (
    <div className="mx-auto max-w-2xl lg:grid lg:max-w-none lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start lg:gap-14">
      <div>
      <div className="flex gap-1" aria-hidden>
        {STEPS.map((s, i) => <div key={s} className={`h-1.5 flex-1 rounded-full ${i <= step ? 'bg-hiviz' : 'bg-line'}`} />)}
      </div>
      <p className="mt-3 text-sm text-mute">Étape {step + 1} sur {STEPS.length} : {STEPS[step]}</p>

      {step === 0 && (
        <section>
          <h1 className="display mt-2 text-4xl lg:text-5xl">Qu’est-ce qui est cassé ?</h1>
          <p className="mt-3 text-mute">Prix de la main-d’œuvre, plus 20 % de frais de service et de mise en relation.</p>
          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            {categories.map((c) => (
              <button key={c.id} onClick={() => { setCategoryId(c.id); setHours(Number(c.min_billed_hours)); setStep(1) }}
                className={`rounded-[20px] border-2 bg-surface p-5 text-left ${c.id === categoryId ? 'border-hiviz' : 'border-line hover:border-mute'}`}>
                <span className="flex justify-between gap-3 font-bold"><span>{c.name}</span><span>{formatEuros(c.hourly_rate_cents)}/h</span></span>
                <span className="mt-1 block text-sm text-mute">{c.description}</span>
                {c.excluded_work && <span className="mt-2 block text-xs text-mute">Non inclus : {c.excluded_work}</span>}
              </button>
            ))}
          </div>
        </section>
      )}

      {step === 1 && category && (
        <section>
          <h1 className="display mt-2 text-3xl">{category.name}</h1>
          <label htmlFor="title" className="label mt-5">En quelques mots</label>
          <input id="title" className="field" maxLength={120} placeholder="Dites ce qui ne va pas"
            value={title} onChange={(e) => setTitle(e.target.value)} />
          {!title && (
            <div className="mt-2 flex flex-wrap gap-2" aria-label="Suggestions">
              {(IDEAS[category.slug] ?? []).map((t) => (
                <button key={t} type="button" onClick={() => setTitle(t)} className="min-h-11 rounded-full border border-line bg-surface px-4 text-sm font-semibold hover:border-hiviz">{t}</button>
              ))}
            </div>
          )}

          <label htmlFor="desc" className="label mt-4">Détails utiles (facultatif)</label>
          <textarea id="desc" className="field" rows={3} maxLength={2000} placeholder="Accès, étage, matériel déjà sur place…"
            value={description} onChange={(e) => setDescription(e.target.value)} />

          <p className="label mt-4">Photos du problème</p>
          <PhotoPicker bucket="mission-photos" max={5} paths={photos}
            onAdd={(p) => setPhotos((x) => [...x, p])} onRemove={(p) => setPhotos((x) => x.filter((y) => y !== p))} />

          <label htmlFor="hours" className="label mt-5">Durée estimée</label>
          <select id="hours" className="field" value={hours} onChange={(e) => setHours(Number(e.target.value))}>
            {hourOptions.map((h) => <option key={h} value={h}>{formatHours(h)} : environ {formatEuros(clientPrice(category.hourly_rate_cents, h).total)}</option>)}
          </select>
          <p className="mt-1 text-xs text-mute">Estimation frais de service et de mise en relation inclus. Le devis est fixé sur place, avant les travaux, avec un minimum de {formatHours(Number(category.min_billed_hours))}.</p>

          <p className="label mt-5">Quand, aujourd’hui ?</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {slots.map((s) => (
              <button key={s} type="button" aria-pressed={chosenSlot === s} onClick={() => setSlot(s)}
                className={`min-h-12 rounded-full border-2 px-2 text-sm font-semibold ${chosenSlot === s ? 'border-hiviz bg-hiviz text-night' : 'border-line bg-surface'}`}>
                {SLOT_LABEL[s]}
              </button>
            ))}
          </div>

          <div className="mt-6 grid grid-cols-[auto_1fr] gap-2">
            <button className="btn-ghost px-6" onClick={() => setStep(0)}>Retour</button>
            <button className="btn-primary" disabled={title.trim().length < 3} onClick={() => setStep(2)}>Continuer</button>
          </div>
        </section>
      )}

      {step === 2 && (
        <section>
          <h1 className="display mt-2 text-3xl">Où intervenir ?</h1>
          <div className="mt-5"><AddressInput value={address} onChange={setAddress} /></div>
          <div className="mt-6 grid grid-cols-[auto_1fr] gap-2">
            <button className="btn-ghost px-6" onClick={() => setStep(1)}>Retour</button>
            <button className="btn-primary" disabled={!address} onClick={() => setStep(3)}>Continuer</button>
          </div>
        </section>
      )}

      {step === 3 && category && address && (
        <section>
          <h1 className="display mt-2 text-3xl">Récapitulatif</h1>
          <dl className="sheet mt-5 space-y-3 text-sm">
            <div className="flex justify-between gap-4"><dt className="text-mute">Travaux</dt><dd className="text-right font-semibold">{category.name}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-mute">Adresse</dt><dd className="text-right font-semibold">{address.label}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-mute">Créneau</dt><dd className="font-semibold">{SLOT_LABEL[chosenSlot]}</dd></div>
            <div className="flex justify-between gap-4 border-t border-line pt-3"><dt className="text-mute">Main-d’œuvre ({formatHours(hours)} à {formatEuros(category.hourly_rate_cents)}/h)</dt><dd className="font-semibold">{formatEuros(clientPrice(category.hourly_rate_cents, hours).labor)}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-mute">{CLIENT_FEE_LABEL} (20 %)</dt><dd className="font-semibold">{formatEuros(clientPrice(category.hourly_rate_cents, hours).serviceFee)}</dd></div>
            {discount > 0 && (
              <div className="flex justify-between gap-4 text-ok"><dt>Réduction fidélité (−10 %)</dt><dd className="font-semibold">− {formatEuros(discount)}</dd></div>
            )}
            <div className="flex justify-between gap-4 border-t border-line pt-3 text-base"><dt>Estimation</dt><dd className="font-bold">{formatEuros(clientPrice(category.hourly_rate_cents, hours).total - discount)}</dd></div>
          </dl>

          <div className="mt-4 rounded-[16px] bg-raised p-4 text-sm">
            <p className="font-semibold">Vous ne payez rien maintenant.</p>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-mute">
              <li>{formatEuros(HOLD_CENTS)} sont bloqués sur votre carte, sans être débités. Il faut donc les avoir sur le compte.</li>
              <li>Sur place, l’intervenant vous envoie son devis. Vous payez d’un glissement si vous êtes d’accord.</li>
              <li>Fabrico garde l’argent. À la fin, votre code le débloque.</li>
            </ol>
            {insured && <p className="mt-3 flex items-start gap-2 font-semibold text-ok">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="mt-0.5 shrink-0" aria-hidden><path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6l8-3z" /><path d="M8.5 12l2.5 2.5 4.5-5" /></svg>
              Intervention couverte par notre assurance responsabilité civile professionnelle.
            </p>}
          </div>

          {canUseLoyalty && !payment && (
            <label className="mt-4 flex items-start gap-3 rounded-[16px] border-2 border-ok/30 bg-ok/5 p-4 text-sm">
              <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-hiviz" checked={useLoyalty} onChange={(e) => setUseLoyalty(e.target.checked)} />
              <span>
                <span className="block font-semibold">Utiliser ma réduction de 10 %</span>
                <span className="text-mute">Vous avez {loyaltyPoints} points : {LOYALTY.threshold} seront utilisés à la fin de l’intervention.</span>
              </span>
            </label>
          )}

          {!open && !payment ? (
            <div className="mt-6 rounded-[16px] bg-raised p-5 text-ink">
              <p className="font-semibold">Les réservations ouvrent très bientôt.</p>
              <p className="mt-1 text-sm text-mute">Aucun paiement n’est possible pour le moment. Cette estimation est calculée avec les vrais tarifs.</p>
              <button className="btn-ghost mt-4 border-line" onClick={() => setStep(2)}>Retour</button>
            </div>
          ) : !payment ? (
            <>
              <label className="mt-5 flex items-start gap-3 text-sm">
                <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-hiviz" checked={accepted} onChange={(e) => { setAccepted(e.target.checked); setError('') }} />
                <span>
                  J’accepte les <Link href="/terms" target="_blank" className="font-semibold underline">conditions générales</Link> et je demande que l’intervention ait lieu aujourd’hui, avant la fin du délai de rétractation. Je perds ce droit une fois l’intervention entièrement réalisée.
                </span>
              </label>
              {!promoEnabled ? null : promoOpen ? (
                <div className="mt-4">
                  <label htmlFor="promo" className="label">Code promo</label>
                  <input id="promo" className="field uppercase" autoComplete="off" autoCapitalize="characters" maxLength={40} value={promo} onChange={(e) => { setPromo(e.target.value); setError('') }} />
                </div>
              ) : <button type="button" className="mt-2 min-h-11 text-sm font-semibold text-plaster" onClick={() => setPromoOpen(true)}>J’ai un code promo</button>}
              {error && <p className="error" role="alert">{error}</p>}
              {needsLogin && (
                <div className="mt-4 rounded-[14px] bg-raised p-4 text-ink">
                  <p className="font-semibold">Dernière étape : identifiez-vous</p>
                  <p className="mt-1 text-sm text-mute">Votre demande est gardée. Après connexion, vous revenez directement ici.</p>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <Link href={`/auth/signup?next=${encodeURIComponent('/reserver?reprise=1')}`} className="btn-small bg-hiviz text-night">Créer un compte</Link>
                    <Link href={`/auth/login?next=${encodeURIComponent('/reserver?reprise=1')}`} className="btn-small border-2 border-line">Se connecter</Link>
                  </div>
                </div>
              )}
              <div className="mt-6 grid grid-cols-[auto_1fr] gap-2">
                <button className="btn-ghost px-6" onClick={() => setStep(2)}>Retour</button>
                <button className="btn-primary" disabled={busy} onClick={createMission}>{busy ? 'Préparation…' : promo.trim() ? 'Lancer la demande' : 'Enregistrer ma carte'}</button>
              </div>
            </>
          ) : (
            <div className="mt-6">
              <p className="mb-3 text-sm">Bloqué, non débité : <strong>{formatEuros(payment.amount)}</strong>. Votre banque peut vous demander de valider sur votre téléphone.</p>
              <Elements stripe={stripePromise} options={{
                clientSecret: payment.clientSecret,
                locale: 'fr',
                appearance: stripeAppearance,
              }}>
                <PaymentForm missionId={payment.missionId} />
              </Elements>
            </div>
          )}
        </section>
      )}
      </div>

      <aside aria-label="Votre demande" className="hidden overflow-hidden rounded-[24px] border border-line bg-surface lg:sticky lg:top-28 lg:block">
        <div className="tape h-6" aria-hidden />
        <div className="p-6">
          <h2 className="display text-xl">Votre demande</h2>
          {!category ? <p className="mt-3 text-mute">Choisissez un type de travaux : le prix estimé s’affiche ici.</p> : (
            <>
              <dl className="mt-4 space-y-3 text-sm">
                <div><dt className="text-mute">Travaux</dt><dd className="break-words font-semibold">{title.trim() || category.name}</dd></div>
                <div><dt className="text-mute">Durée et créneau</dt><dd className="font-semibold">{formatHours(hours)}, {SLOT_LABEL[chosenSlot].toLowerCase()}</dd></div>
                {address && <div><dt className="text-mute">Adresse</dt><dd className="font-semibold">{address.label}</dd></div>}
              </dl>
              <div className="mt-5 border-t border-line pt-4">
                <p className="text-sm text-mute">Estimation, frais inclus</p>
                <p className="display mt-1 text-4xl tabular-nums text-hiviz">{formatEuros((estimate?.total ?? 0) - discount)}</p>
              </div>
            </>
          )}
          <p className="mt-5 border-t border-line pt-4 text-sm text-mute">Vous payez sur place, après avoir accepté le devis. L’argent est gardé jusqu’à la fin des travaux.</p>
        </div>
      </aside>
    </div>
  )
}

function PaymentForm({ missionId }: { missionId: string }) {
  const stripe = useStripe()
  const elements = useElements()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function pay(e: React.FormEvent) {
    e.preventDefault()
    if (!stripe || !elements) return
    setBusy(true); setError('')
    const { error: err } = await stripe.confirmPayment({
      elements,
      confirmParams: { return_url: `${window.location.origin}/missions/${missionId}` },
    })
    if (err) { setError(err.message ?? 'Paiement refusé.'); setBusy(false) }
  }

  return (
    <form onSubmit={pay}>
      <PaymentElement />
      {error && <p className="error">{error}</p>}
      <button className="btn-primary mt-5" disabled={!stripe || busy}>{busy ? 'Vérification…' : 'Valider ma carte et lancer la recherche'}</button>
    </form>
  )
}
