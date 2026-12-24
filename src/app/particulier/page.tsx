import Link from 'next/link'
import Page from '@/components/Page'
import { getCategories } from '@/lib/catalog'
import { insuranceActive } from '@/lib/launch'
import { formatEuros } from '@/lib/money'

export const metadata = { title: "Particulier" }

export default async function Particulier() {
  const categories = await getCategories()
  const insured = insuranceActive()
  const today = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Paris' }).format(new Date())

  return (
    <Page>
      <section className="max-w-[46rem]">
        <div className="tape rounded-[6px] px-3 pb-2 pt-6 sm:max-w-md">
          <p className="text-sm font-bold text-night">Pour aujourd’hui, {today}</p>
        </div>
        <h1 className="display mt-7 text-[2.65rem] lg:text-6xl">Un bricoleur chez vous aujourd’hui.</h1>
        <p className="mt-4 text-lg text-mute">
          Fuite sous l’évier, lame de parquet, meuble à monter, luminaire à changer.
          25 €/h de main-d’œuvre, frais affichés avant de payer. L’argent est gardé par Fabrico jusqu’à votre confirmation.
        </p>
        <Link href="/reserver" className="btn-primary mt-7 sm:w-auto sm:px-8">Réserver une intervention</Link>
      </section>

      <div className="lg:mt-6 lg:grid lg:grid-cols-[minmax(0,1.3fr)_minmax(0,0.7fr)] lg:gap-16">
      <section className="mt-12">
        <h2 className="text-xl font-bold">Ce que nos intervenants font</h2>
        <ul className="mt-3 divide-y divide-line border-y border-line">
          {categories.map((c) => (
            <li key={c.id}>
              <Link href={`/reserver?c=${c.slug}`} className="flex items-start justify-between gap-4 py-4">
                <div>
                  <p className="font-semibold">{c.name}</p>
                  <p className="mt-1 text-sm text-mute">{c.description}</p>
                </div>
                <div className="shrink-0 text-right"><p className="font-bold">{formatEuros(c.hourly_rate_cents)}/h</p><p className="text-xs text-mute">+ 20 % de frais</p></div>
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-sm text-mute">
          Gros œuvre, gaz, tableau électrique et travaux en hauteur ne sont pas proposés.
        </p>
        <p className="mt-2 text-sm text-mute">
          Tarif : 25 €/h de main-d’œuvre + 20 % de frais de service et de mise en relation, 1 h minimum. Le matériel éventuel est refacturé au prix du ticket.
        </p>
      </section>

      <section className="mt-12">
        <h2 className="text-xl font-bold">Comment ça se passe</h2>
        <ol className="mt-4 space-y-5">
          {[
            ['Décrivez le problème', 'Deux ou trois photos suffisent. Vous voyez le tarif horaire avant de réserver.'],
            ['Un intervenant proche accepte', 'Vous échangez avec lui dans l’app jusqu’à son arrivée.'],
            ['Vous acceptez le devis sur place', 'Vous payez Fabrico d’un glissement, avant les travaux.'],
            ['Votre code débloque son argent', 'À la fin, vous dites si tout va bien. Sinon, l’argent reste gardé.'],
          ].map(([t, d], i) => (
            <li key={t} className="flex gap-4">
              <span className="display grid h-10 w-10 shrink-0 place-items-center rounded-full bg-hiviz text-lg text-night">{i + 1}</span>
              <div>
                <p className="font-semibold">{t}</p>
                <p className="text-sm text-mute">{d}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>
      </div>

      <p className="mt-12 text-center text-sm">
        Vous êtes bricoleur ? <Link href="/handyman/dashboard" className="font-semibold text-plaster underline underline-offset-4">Proposer mes services</Link>
      </p>

      {insured && (
        <p className="mt-8 text-center text-xs text-mute">
        Chaque intervention est couverte par notre assurance responsabilité civile professionnelle.
      </p>
      )}
    </Page>
  )
}
