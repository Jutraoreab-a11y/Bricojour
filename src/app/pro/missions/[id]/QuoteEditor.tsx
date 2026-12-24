'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import PhotoPicker from '@/components/PhotoPicker'
import { missionAction } from '@/components/ActionButton'
import { MAX_EXPENSES, PLATFORM_FEE_RATE } from '@/lib/config'
import { formatEuros, formatHours } from '@/lib/money'

type Draft = { key: string; label: string; euros: string; photo: string | null }
const toCents = (euros: string) => Math.round((parseFloat(euros.replace(/\s/g, '').replace(',', '.')) || 0) * 100)
const newDraft = (): Draft => ({ key: crypto.randomUUID(), label: '', euros: '', photo: null })

/** Devis de départ ou supplément : temps, matériel, et ce que l'intervenant gagne. */
export default function QuoteEditor({ missionId, extra, rateCents, startHours, minHours, maxHours, onSent }: {
  missionId: string; extra: boolean; rateCents: number; startHours: number; minHours: number; maxHours: number; onSent: () => void
}) {
  const router = useRouter()
  const [hours, setHours] = useState(startHours)
  const [drafts, setDrafts] = useState<Draft[]>([])
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const step = (d: number) => { setError(''); setHours((h) => Math.min(maxHours, Math.max(minHours, h + d))) }
  const update = (key: string, patch: Partial<Draft>) => { setError(''); setDrafts((ds) => ds.map((d) => (d.key === key ? { ...d, ...patch } : d))) }
  const labor = Math.round(rateCents * hours)
  const fee = Math.round(labor * PLATFORM_FEE_RATE)
  const materials = drafts.reduce((s, d) => s + toCents(d.euros), 0)

  async function send() {
    for (const [i, d] of drafts.entries()) {
      if (d.label.trim().length < 2) return setError(`Matériel ${i + 1} : indiquez son nom.`)
      if (toCents(d.euros) <= 0) return setError(`Matériel ${i + 1} : indiquez son prix en euros.`)
    }
    if (hours === 0 && !drafts.length) return setError('Ajoutez du temps ou du matériel.')
    setBusy(true); setError('')
    const r = await missionAction(missionId, 'quote', {
      hours, note: note.trim(),
      materials: drafts.map((d) => ({ label: d.label.trim(), amountCents: toCents(d.euros), photoPath: d.photo })),
    })
    setBusy(false)
    if (!r.ok) { setError(r.message ?? 'Devis non envoyé. Réessayez.'); router.refresh(); return }
    onSent()
    router.refresh()
  }

  return (
    <div>
      <div className="sheet">
        <p className="label">{extra ? 'Temps en plus' : 'Temps nécessaire'}</p>
        <div className="flex items-center justify-between gap-3">
          <button type="button" className="grid h-14 w-14 place-items-center rounded-[14px] bg-concrete text-2xl font-bold disabled:opacity-40" disabled={hours <= minHours} onClick={() => step(-0.25)} aria-label="Moins 15 minutes">−</button>
          <p className="display text-4xl" aria-live="polite">{formatHours(hours)}</p>
          <button type="button" className="grid h-14 w-14 place-items-center rounded-[14px] bg-concrete text-2xl font-bold disabled:opacity-40" disabled={hours >= maxHours} onClick={() => step(0.25)} aria-label="Plus 15 minutes">+</button>
        </div>
        <p className="mt-2 text-center text-xs text-mute">{extra ? `Jusqu’à ${formatHours(maxHours)} de plus.` : `De ${formatHours(minHours)} à ${formatHours(maxHours)}, au quart d’heure.`}</p>
      </div>

      <h3 className="mt-5 font-bold">Matériel à acheter ou à fournir</h3>
      <p className="text-sm text-mute">Il vous est remboursé en totalité, sans commission. La photo aide le client à dire oui.</p>
      {drafts.length > 0 && (
        <ul className="mt-3 space-y-3">
          {drafts.map((d, i) => (
            <li key={d.key} className="sheet !p-4">
              <div className="flex items-center justify-between">
                <p className="text-sm font-bold">Matériel {i + 1}</p>
                <button type="button" className="min-h-11 text-sm font-semibold text-alert" onClick={() => setDrafts((ds) => ds.filter((x) => x.key !== d.key))}>Retirer</button>
              </div>
              <div className="grid gap-3 sm:grid-cols-[1fr_9rem]">
                <div><label className="label" htmlFor={`l-${d.key}`}>Article</label><input id={`l-${d.key}`} className="field" maxLength={120} placeholder="Nom de l’article" value={d.label} onChange={(e) => update(d.key, { label: e.target.value })} /></div>
                <div><label className="label" htmlFor={`a-${d.key}`}>Prix (€)</label><input id={`a-${d.key}`} className="field" inputMode="decimal" placeholder="0,00" value={d.euros} onChange={(e) => update(d.key, { euros: e.target.value })} /></div>
              </div>
              <p className="label mt-3">Photo (facultative)</p>
              <PhotoPicker bucket="material-receipts" max={1} paths={d.photo ? [d.photo] : []}
                onAdd={(p) => update(d.key, { photo: p })} onRemove={() => update(d.key, { photo: null })} addLabel="Photo ou ticket" />
            </li>
          ))}
        </ul>
      )}
      {drafts.length < MAX_EXPENSES && <button type="button" className="btn-ghost mt-3" onClick={() => setDrafts((ds) => [...ds, newDraft()])}>+ Ajouter du matériel</button>}

      <label htmlFor="note" className="label mt-5">Un mot pour le client (facultatif)</label>
      <textarea id="note" className="field" rows={2} maxLength={500} placeholder="Ce que vous allez faire" value={note} onChange={(e) => setNote(e.target.value)} />

      <dl className="sheet mt-4 space-y-2 text-sm">
        <div className="flex justify-between gap-4"><dt className="text-mute">Main-d’œuvre</dt><dd>{formatEuros(labor)}</dd></div>
        <div className="flex justify-between gap-4"><dt className="text-mute">Commission Fabrico (10 %)</dt><dd>− {formatEuros(fee)}</dd></div>
        {materials > 0 && <div className="flex justify-between gap-4"><dt className="text-mute">Matériel</dt><dd>+ {formatEuros(materials)}</dd></div>}
        <div className="flex items-end justify-between gap-4 border-t border-line pt-3 font-bold"><dt>Pour vous</dt><dd className="display text-2xl text-hiviz">{formatEuros(labor - fee + materials)}</dd></div>
      </dl>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn-primary mt-4" disabled={busy} onClick={send}>{busy ? 'Envoi…' : extra ? 'Proposer ce supplément' : 'Envoyer le devis au client'}</button>
    </div>
  )
}
