'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import PushBanner from '@/components/PushBanner'
import AutoRefresh from '@/components/AutoRefresh'
import SignedImage from '@/components/SignedImage'
import { missionAction } from '@/components/ActionButton'
import ZoneEditor, { saveZone } from '@/components/ZoneEditor'
import { formatEuros, formatHours, split } from '@/lib/money'
import { SLOT_LABEL } from '@/lib/status'
import type { Mission } from '@/lib/types'

export type Offer = {
  mission_id: string
  title: string
  category_name: string
  area_label: string | null
  distance_m: number | null
  estimated_hours: number
  hourly_rate_cents: number
  min_billed_hours: number
  slot: Mission['slot']
  photo_paths: string[]
  is_test: boolean
}

export default function ProDashboard({ available, address, radiusKm, skills, offers, side, children }: {
  available: boolean; address: string | null; radiusKm: number; skills: 'approved' | 'pending' | 'none'; offers: Offer[]
  side?: React.ReactNode; children?: React.ReactNode
}) {
  const router = useRouter()
  const [isAvailable, setIsAvailable] = useState(available)
  const [zoneOpen, setZoneOpen] = useState(false)
  const [msg, setMsg] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function toggle() {
    setMsg('')
    // Sans point de départ, on le demande ici puis on active la disponibilité dans la foulée.
    if (!isAvailable && !address) { setZoneOpen(true); return }
    const next = !isAvailable
    setIsAvailable(next); setSaving(true)
    const r = await saveZone({ available: next }).catch(() => ({ ok: false, message: undefined, needsAddress: false }))
    setSaving(false)
    if (!r.ok) {
      setIsAvailable(!next)
      if (r.needsAddress) setZoneOpen(true)
      setMsg(r.message ?? 'Mise à jour impossible. Réessayez.')
    }
    router.refresh()
  }

  async function respond(missionId: string, action: 'accept' | 'decline') {
    setBusyId(missionId); setMsg('')
    const r = await missionAction(missionId, action)
    setBusyId(null)
    if (action === 'accept' && r.ok) { router.push(`/pro/missions/${missionId}`); return }
    if (!r.ok) setMsg(r.message ?? 'Action impossible.')
    router.refresh()
  }

  return (
    <div className="mt-6 lg:mt-9 lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start lg:gap-x-10">
      <div className="lg:order-2 lg:sticky lg:top-28">
      <AutoRefresh />
      <PushBanner text="Activez les alertes : les missions sont attribuées au premier qui accepte." />

      <button onClick={toggle} disabled={saving} aria-pressed={isAvailable}
        className={`flex w-full items-center justify-between rounded-[20px] p-5 text-left transition-colors ${isAvailable ? 'bg-hiviz text-night' : 'bg-surface border border-line'}`}>
        <span>
          <span className="display block text-2xl">{isAvailable ? 'Disponible' : 'Indisponible'}</span>
          <span className="text-sm">{isAvailable ? `Vous recevez les missions à moins de ${radiusKm} km.` : 'Touchez pour recevoir des missions.'}</span>
        </span>
        <span className={`relative h-8 w-14 shrink-0 rounded-full ${isAvailable ? 'bg-night' : 'bg-line'}`} aria-hidden>
          <span className={`absolute top-1 h-6 w-6 rounded-full bg-ink transition-[left] ${isAvailable ? 'left-7' : 'left-1'}`} />
        </span>
      </button>
      <div className="sheet mt-3">
        {zoneOpen ? (
          <>
            <h2 className="mb-3 font-bold">Où travaillez-vous ?</h2>
            <ZoneEditor address={address} radiusKm={radiusKm} goOnline={!isAvailable && !address}
              onSaved={() => { if (!address) setIsAvailable(true); setZoneOpen(false) }} />
            <button className="mt-1 min-h-11 w-full text-sm font-semibold text-mute" onClick={() => setZoneOpen(false)}>Fermer</button>
          </>
        ) : (
          <div className="flex items-center justify-between gap-3">
            <p className="min-w-0 text-sm"><span className="block font-semibold">Je me déplace jusqu’à {radiusKm} km</span><span className="block truncate text-mute">{address ?? 'Point de départ à indiquer'}</span></p>
            <button className="min-h-11 shrink-0 text-sm font-semibold text-plaster" onClick={() => setZoneOpen(true)}>Changer le rayon</button>
          </div>
        )}
      </div>
      {skills !== 'approved' && (
        <div className="sheet mt-3 text-sm">
          <p className="font-semibold">{skills === 'pending' ? 'Vos compétences sont en cours d’examen.' : 'Aucune compétence débloquée.'}</p>
          <p className="mt-1 text-mute">{skills === 'pending' ? 'Dès notre accord, les missions arrivent ici.' : 'Montrez deux photos de vos réalisations pour recevoir de vraies missions.'}</p>
          {skills === 'none' && <Link href="/pro/inscription" className="btn-dark mt-3">Ajouter mes réalisations</Link>}
        </div>
      )}
      {msg && <p className="mt-2 text-sm" role="status">{msg}</p>}
      <div className="hidden lg:block">{side}</div>
      </div>

      <div>
      <section className="mt-8 lg:mt-0">
        <h2 className="text-xl font-bold">Missions proposées</h2>
        {offers.length === 0 ? (
          <p className="sheet mt-3 text-mute lg:p-8">{isAvailable ? `Aucune demande à moins de ${radiusKm} km pour l’instant. Restez disponible, ou agrandissez votre zone.` : 'Passez disponible pour voir les demandes autour de vous.'}</p>
        ) : (
          <ul className="mt-3 grid gap-3 xl:grid-cols-2">
            {offers.map((o) => (
              <li key={o.mission_id} className="sheet">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm text-mute">{o.category_name}{o.is_test && <span className="chip mt-1 block w-fit bg-plaster/10 text-plaster">Test, non payée</span>}</p>
                    <p className="text-lg font-bold">{o.title}</p>
                  </div>
                  <p className="display shrink-0 text-xl">{formatEuros(o.hourly_rate_cents)}/h</p>
                </div>
                <p className="mt-2 text-sm text-mute">
                  {o.area_label}{o.distance_m != null ? `, à ${(o.distance_m / 1000).toFixed(1).replace('.', ',')} km` : ''}.
                  {' '}{SLOT_LABEL[o.slot]}, environ {formatHours(Number(o.estimated_hours))}.
                </p>
                {(() => {
                  const e = split(o.hourly_rate_cents, Number(o.estimated_hours), Number(o.min_billed_hours))
                  return (
                    <dl className="mt-3 space-y-1 rounded-[12px] bg-concrete p-3 text-sm">
                      <div className="flex justify-between"><dt className="text-mute">Heures prévues ({formatHours(Number(o.estimated_hours))} × {formatEuros(o.hourly_rate_cents)})</dt><dd>{formatEuros(e.labor)}</dd></div>
                      <div className="flex justify-between"><dt className="text-mute">Commission de service Fabrico (10 %)</dt><dd>− {formatEuros(e.fee)}</dd></div>
                      <div className="flex justify-between font-bold"><dt>Estimation pour vous</dt><dd>{formatEuros(e.net)}</dd></div>
                      <p className="pt-1 text-xs text-mute">Sur place, vous fixez le temps et le matériel dans votre devis.</p>
                    </dl>
                  )
                })()}
                {o.photo_paths.length > 0 && (
                  <div className="mt-3 flex gap-2">
                    {o.photo_paths.slice(0, 3).map((p) => <SignedImage key={p} bucket="mission-photos" path={p} alt="Photo du problème" className="h-16 w-16 rounded-[10px]" />)}
                  </div>
                )}
                <p className="mt-2 text-xs text-mute">L’adresse exacte s’affiche quand vous acceptez.</p>
                <div className="mt-4 grid grid-cols-[auto_1fr] gap-2">
                  <button className="btn-ghost px-5" disabled={busyId === o.mission_id} onClick={() => respond(o.mission_id, 'decline')}>Passer</button>
                  <button className="btn-primary" disabled={busyId === o.mission_id} onClick={() => respond(o.mission_id, 'accept')}>
                    {busyId === o.mission_id ? 'Un instant…' : 'Accepter la mission'}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      {children}
      <div className="lg:hidden">{side}</div>
      </div>
    </div>
  )
}
