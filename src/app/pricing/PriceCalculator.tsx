'use client'

import { useState } from 'react'
import { CLIENT_FEE_LABEL, PROVIDER_FEE_LABEL } from '@/lib/config'
import { formatEuros, formatHours, loyaltyDiscount, marketplaceSplit } from '@/lib/money'

function Row({ dt, dd, strong }: { dt: string; dd: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-4 ${strong ? 'border-t border-line pt-3 text-base font-bold' : ''}`}>
      <dt className={strong ? '' : 'text-mute'}>{dt}</dt>
      <dd className={`shrink-0 tabular-nums ${strong ? 'display text-2xl' : ''}`}>{dd}</dd>
    </div>
  )
}

/** Les deux côtés d'une même intervention, avec la durée et le matériel choisis par le visiteur. */
export default function PriceCalculator({ rate }: { rate: number }) {
  const [hours, setHours] = useState(1)
  const [euros, setEuros] = useState('')
  const amount = Number(euros.replace(/\s/g, '').replace(',', '.'))
  const materials = Number.isFinite(amount) && amount > 0 ? Math.min(Math.round(amount * 100), 100_000) : 0
  const s = marketplaceSplit(rate, hours, materials)
  const work = `Main-d’œuvre (${formatHours(hours)} × ${formatEuros(rate)})`

  return (
    <section aria-labelledby="calc-title" className="mt-10">
      <h2 id="calc-title" className="display text-2xl lg:text-3xl">Calculez, des deux côtés</h2>
      <div className="mt-5 grid gap-4 lg:grid-cols-3">
        <div className="sheet lg:p-7">
          <label htmlFor="calc-hours" className="label">Durée : <span className="text-hiviz">{formatHours(hours)}</span></label>
          <input id="calc-hours" type="range" min={1} max={4} step={0.25} value={hours} onChange={(e) => setHours(Number(e.target.value))} className="h-11 w-full accent-hiviz" aria-valuetext={formatHours(hours)} />
          <label htmlFor="calc-mat" className="label mt-4">Matériel acheté sur place (€, facultatif)</label>
          <input id="calc-mat" className="field" inputMode="decimal" maxLength={7} placeholder="0,00" value={euros} onChange={(e) => setEuros(e.target.value)} />
        </div>
        <div className="sheet flex flex-col lg:p-7">
          <h3 className="text-lg font-bold">Vous êtes un particulier</h3>
          <dl className="mt-4 flex-1 space-y-2.5 text-sm">
            <Row dt={work} dd={formatEuros(s.labor)} />
            <Row dt={`${CLIENT_FEE_LABEL} (20 %)`} dd={formatEuros(s.feeClient)} />
            {materials > 0 && <Row dt="Matériel, au prix du ticket" dd={formatEuros(s.materials)} />}
            <Row strong dt="Vous payez" dd={formatEuros(s.gross)} />
          </dl>
          <p className="mt-4 text-xs text-mute">Votre carte est seulement bloquée à la réservation. Le montant réel est débité à la fin de l’intervention et gardé jusqu’à votre confirmation. Avec 100 points de fidélité : − {formatEuros(loyaltyDiscount(s.labor, s.feeClient))}.</p>
        </div>
        <div className="sheet flex flex-col lg:p-7">
          <h3 className="text-lg font-bold">Vous êtes intervenant</h3>
          <dl className="mt-4 flex-1 space-y-2.5 text-sm">
            <Row dt={work} dd={formatEuros(s.labor)} />
            <Row dt={`${PROVIDER_FEE_LABEL} (20 %)`} dd={`− ${formatEuros(s.feeProvider)}`} />
            {materials > 0 && <Row dt="Matériel remboursé à 100 %" dd={`+ ${formatEuros(s.materials)}`} />}
            <Row strong dt="Vous recevez" dd={formatEuros(s.payout)} />
          </dl>
          <p className="mt-4 text-xs text-mute">Versé dès que le client confirme, ou après 48 h sans signalement. Vous déclarez vous-même vos revenus.</p>
        </div>
      </div>
      <p className="mt-4 text-sm text-mute">Part de Fabrico sur cette intervention : {formatEuros(s.margin)}, frais bancaires compris.</p>
    </section>
  )
}
