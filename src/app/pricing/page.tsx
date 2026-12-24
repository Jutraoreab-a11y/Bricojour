import Link from 'next/link'
import Page from '@/components/Page'
import Estimator from '@/components/Estimator'
import { FALLBACK_CATEGORIES } from '@/lib/catalog'
import { clientHourly, formatEuros } from '@/lib/money'

export const metadata = {
  title: 'Nos prix',
  description: 'Le prix d’une intervention Fabrico, tout compris, payé après les travaux.',
}

const RATE = 2500

export default function Pricing() {
  const services = FALLBACK_CATEGORIES.map((c) => ({ slug: c.slug, name: c.name, rate: c.hourly_rate_cents, min: Number(c.min_billed_hours), max: Number(c.max_hours) }))
  const rules = [
    { t: 'Le tarif', d: `${formatEuros(clientHourly(RATE))} de l’heure, frais de service compris, pour tous les travaux proposés. Compté au quart d’heure, avec un minimum d’une heure.` },
    { t: 'Le matériel', d: 'Il figure dans le devis au prix d’achat, sans supplément. Vous l’acceptez avant qu’il soit compté.' },
    { t: 'Le paiement', d: 'Publier une demande est gratuit et sans carte. Le montant du devis accepté est réservé sur votre carte, puis débité après les travaux.' },
    { t: 'La fidélité', d: '1 € payé hors matériel = 1 point. Dès 100 points, 10 % de réduction sur la main-d’œuvre de l’intervention suivante.' },
  ]
  return (
    <Page>
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:items-start lg:gap-16">
        <div>
          <h1 className="display text-4xl lg:text-5xl">Un prix simple, payé quand c’est réparé.</h1>
          <dl className="mt-8 space-y-6 border-t border-line pt-8">
            {rules.map((r) => <div key={r.t}><dt className="text-lg font-bold">{r.t}</dt><dd className="mt-1 text-mute">{r.d}</dd></div>)}
          </dl>
          <p className="mt-8 text-sm text-mute">Vous êtes bricoleur ? <Link href="/intervenant" className="font-semibold text-plaster underline underline-offset-4">Voir l’espace intervenant</Link></p>
        </div>
        <Estimator services={services} cta="Continuer avec ce prix" />
      </div>
    </Page>
  )
}
