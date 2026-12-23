import Link from 'next/link'
import Page from '@/components/Page'
import PriceCalculator from './PriceCalculator'
import { formatEuros } from '@/lib/money'
import { insuranceActive } from '@/lib/launch'

export const metadata = {
  title: 'Transparence des tarifs',
  description: 'Comment est calculé le prix d’une intervention Fabrico, côté particulier et côté intervenant.',
}

const RATE = 2500

export default function Pricing() {
  const rules = [
    { t: 'Le tarif de base', d: `${formatEuros(RATE)} de l’heure, quelle que soit la catégorie. Décompte au quart d’heure, avec un minimum d’une heure.` },
    { t: 'Le matériel', d: 'Refacturé au prix exact du ticket, sur photo du justificatif, sans aucune commission.' },
    { t: 'La fidélité', d: '1 € payé hors matériel = 1 point. Dès 100 points, 10 % de réduction sur la main-d’œuvre et les frais, pris en charge par Fabrico.' },
    { t: 'Ce que garde Fabrico', d: `20 % côté particulier et 20 % côté intervenant, pour la mise en relation, le paiement sécurisé${insuranceActive() ? ', l’assurance' : ''} et le service client.` },
  ]
  return (
    <Page>
      <h1 className="display text-4xl lg:text-5xl">Transparence des tarifs</h1>
      <p className="mt-4 max-w-[44rem] text-lg text-mute">Pas de devis, pas d’abonnement. Fabrico se rémunère uniquement par une commission sur chaque intervention payée.</p>
      <PriceCalculator rate={RATE} />
      <dl className="mt-12 grid gap-x-10 gap-y-7 border-t border-line pt-10 md:grid-cols-2">
        {rules.map((r) => <div key={r.t}><dt className="text-lg font-bold">{r.t}</dt><dd className="mt-1 text-mute">{r.d}</dd></div>)}
      </dl>
      <div className="mt-10 flex flex-col gap-3 sm:flex-row">
        <Link href="/reserver" className="btn-primary sm:w-auto sm:px-8">Réserver une intervention</Link>
        <Link href="/intervenant" className="btn-ghost sm:w-auto sm:px-8">Devenir intervenant</Link>
      </div>
    </Page>
  )
}
