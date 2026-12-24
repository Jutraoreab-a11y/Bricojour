'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import AddressInput, { type Address } from '@/components/AddressInput'
import { MAX_RADIUS_KM } from '@/lib/config'

export async function saveZone(values: { available?: boolean; address?: Address; radiusKm?: number }) {
  const res = await fetch('/api/pro/zone', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(values) })
  const data = await res.json().catch(() => ({}))
  return { ok: res.ok, message: data.message as string | undefined, needsAddress: data.needsAddress === true }
}

/** Point de départ (adresse ou position) et rayon, enregistrés ensemble. */
export default function ZoneEditor({ address, radiusKm, goOnline, onSaved }: {
  address: string | null; radiusKm: number; goOnline?: boolean; onSaved?: () => void
}) {
  const router = useRouter()
  const [place, setPlace] = useState<Address | null>(null)
  const [changing, setChanging] = useState(!address)
  const [radius, setRadius] = useState(radiusKm)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  async function save() {
    if (!place && !address) { setMsg({ ok: false, text: 'Choisissez votre adresse dans la liste, ou utilisez votre position.' }); return }
    setBusy(true); setMsg(null)
    const r = await saveZone({ radiusKm: radius, ...(place ? { address: place } : {}), ...(goOnline ? { available: true } : {}) })
    setBusy(false)
    if (!r.ok) { setMsg({ ok: false, text: r.message ?? 'Zone non enregistrée. Réessayez.' }); return }
    setMsg({ ok: true, text: 'Zone enregistrée.' })
    if (place) setChanging(false)
    router.refresh()
    onSaved?.()
  }

  return (
    <div>
      {changing ? (
        <AddressInput label="Votre point de départ" value={place} onChange={setPlace} />
      ) : (
        <div className="flex items-start justify-between gap-3">
          <p className="min-w-0 text-sm"><span className="block text-mute">Point de départ</span><span className="font-semibold">{place?.label ?? address}</span></p>
          <button type="button" className="min-h-11 shrink-0 text-sm font-semibold text-plaster" onClick={() => setChanging(true)}>Changer</button>
        </div>
      )}
      <label htmlFor="radius" className="mt-4 flex items-baseline justify-between gap-3 text-sm text-mute">
        Je me déplace jusqu’à <strong className="display text-2xl text-ink">{radius} km</strong>
      </label>
      <input id="radius" type="range" min={2} max={MAX_RADIUS_KM} step={1} value={radius} className="mt-1 h-11 w-full accent-hiviz"
        onChange={(e) => { setRadius(Number(e.target.value)); setMsg(null) }} />
      <div className="flex justify-between text-xs text-mute" aria-hidden><span>2 km</span><span>{MAX_RADIUS_KM} km</span></div>
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Rayons courants">
        {[5, 10, 25, 50, MAX_RADIUS_KM].map((km) => (
          <button key={km} type="button" aria-pressed={radius === km} onClick={() => { setRadius(km); setMsg(null) }}
            className={`min-h-11 rounded-full border-2 px-4 text-sm font-semibold ${radius === km ? 'border-hiviz bg-hiviz text-night' : 'border-line'}`}>{km} km</button>
        ))}
      </div>
      {msg && <p className={msg.ok ? 'mt-3 text-sm font-semibold text-ok' : 'error'} role="status">{msg.text}</p>}
      <button type="button" className={`${goOnline ? 'btn-primary' : 'btn-dark'} mt-4`} disabled={busy} onClick={save}>
        {busy ? 'Enregistrement…' : goOnline ? 'Enregistrer et me rendre disponible' : 'Enregistrer ma zone'}
      </button>
    </div>
  )
}
