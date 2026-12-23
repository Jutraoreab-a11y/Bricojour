import Link from 'next/link'
import { LOYALTY } from '@/lib/config'

/** Solde de points et progression vers la réduction de 10 %. */
export default function LoyaltyCard({ points }: { points: number }) {
  const balance = Math.max(0, points)
  const unlocked = balance >= LOYALTY.threshold
  const progress = Math.min(100, Math.round((balance / LOYALTY.threshold) * 100))
  return (
    <section className={`mt-5 rounded-[24px] p-5 ${unlocked ? 'bg-hiviz text-night' : 'border border-line bg-surface'}`} aria-label="Programme de fidélité">
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-bold">Vos points fidélité</p>
        <p className="display text-3xl tabular-nums">{balance}</p>
      </div>
      <div className={`mt-3 h-2.5 overflow-hidden rounded-full ${unlocked ? 'bg-night/20' : 'bg-line'}`} role="progressbar" aria-valuemin={0} aria-valuemax={LOYALTY.threshold} aria-valuenow={Math.min(balance, LOYALTY.threshold)}>
        <div className={`h-full rounded-full ${unlocked ? 'bg-night' : 'bg-hiviz'}`} style={{ width: `${progress}%` }} />
      </div>
      <p className="mt-3 text-sm">
        {unlocked
          ? <>Votre réduction de 10 % est disponible : elle vous sera proposée à votre prochaine réservation. <Link href="/reserver" className="font-semibold underline">Réserver</Link></>
          : <>Encore {LOYALTY.threshold - balance} points pour débloquer −10 % sur votre prochaine intervention. 1 € payé sur Fabrico = 1 point.</>}
      </p>
    </section>
  )
}
