'use client'

import { useState } from 'react'
import Link from 'next/link'
import { clientPrice, formatEuros, formatHours } from '@/lib/money'

/** Estimation en direct aux tarifs du catalogue ; le choix est repris sur la page de réservation. */
export default function Estimator({ services, cta }: {
  services: { slug: string; name: string; rate: number; min: number; max: number }[]
  cta: string
}) {
  const [slug, setSlug] = useState(services[0].slug)
  const [wanted, setWanted] = useState(1)
  const s = services.find((x) => x.slug === slug) ?? services[0]
  const hours = Math.min(Math.max(wanted, s.min), s.max)
  const p = clientPrice(s.rate, hours, s.min)
  const step = (d: number) => setWanted(Math.min(Math.max(hours + d, s.min), s.max))
  const round = 'grid h-12 w-12 shrink-0 place-items-center rounded-full bg-night text-2xl font-bold text-ink disabled:opacity-40'

  return (
    <section aria-labelledby="estimator-title" className="mx-auto w-full max-w-[27rem] overflow-hidden rounded-[24px] bg-hiviz text-night shadow-[0_30px_70px_-20px_rgba(0,0,0,0.7)] lg:mx-0 lg:justify-self-end">
      <div className="tape h-7" aria-hidden />
      <div className="p-6 sm:p-7">
        <h2 id="estimator-title" className="display text-2xl">Calculez votre prix</h2>
        <label htmlFor="est-service" className="mt-5 block text-sm font-semibold">Type de travaux</label>
        <select id="est-service" value={slug} onChange={(e) => setSlug(e.target.value)}
          className="mt-2 block min-h-12 w-full rounded-[16px] border-2 border-night bg-night px-4 text-base font-semibold text-ink">
          {services.map((x) => <option key={x.slug} value={x.slug}>{x.name}</option>)}
        </select>
        <p className="mt-5 text-sm font-semibold" id="est-hours">Durée estimée</p>
        <div className="mt-2 flex items-center justify-between gap-3" role="group" aria-labelledby="est-hours">
          <button type="button" className={round} onClick={() => step(-0.5)} disabled={hours <= s.min} aria-label="Moins 30 minutes">−</button>
          <p className="display text-3xl tabular-nums" aria-live="polite">{formatHours(hours)}</p>
          <button type="button" className={round} onClick={() => step(0.5)} disabled={hours >= s.max} aria-label="Plus 30 minutes">+</button>
        </div>
        <dl className="mt-5 space-y-2 border-t-2 border-dashed border-night/40 pt-4">
          <div className="flex justify-between gap-4"><dt>Main-d’œuvre</dt><dd className="font-semibold tabular-nums">{formatEuros(p.labor)}</dd></div>
          <div className="flex justify-between gap-4"><dt>Frais de service (20 %)</dt><dd className="font-semibold tabular-nums">{formatEuros(p.serviceFee)}</dd></div>
          <div className="flex items-baseline justify-between gap-4 pt-1"><dt className="font-bold">Total estimé</dt><dd className="display text-4xl tabular-nums">{formatEuros(p.total)}</dd></div>
        </dl>
        <Link href={`/reserver?c=${s.slug}&h=${hours}`} className="btn mt-5 bg-night text-ink hover:bg-concrete">{cta}</Link>
        <p className="mt-3 text-center text-sm">Seules les heures réelles sont facturées, hors matériel éventuel.</p>
      </div>
    </section>
  )
}
