import Link from 'next/link'
import Page from '@/components/Page'
import { formatEuros, split } from '@/lib/money'

export const metadata = { title: 'Intervenant' }

const RATE = 2500

export default function Intervenant() {
  const { net } = split(RATE, 1)
  return (
    <Page>
      <div className="lg:grid lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] lg:items-start lg:gap-x-16">
      <div>
      <div className="tape h-6 w-28 rounded-[4px]" aria-hidden />
      <h1 className="display mt-6 text-[2.6rem] lg:text-6xl">Des missions près de chez vous, quand vous voulez.</h1>
      <p className="mt-4 text-lg text-mute">
        Petits dépannages du jour : un joint, une étagère, un luminaire. Vous passez disponible, vous acceptez ce qui vous arrange.
      </p>

      </div>
      <div className="mt-8 rounded-[24px] bg-raised p-6 text-ink lg:row-span-2 lg:mt-12 lg:p-8">
        <p className="text-sm text-mute">Vous gagnez</p>
        <p className="display mt-1 text-5xl text-hiviz">{formatEuros(net)}/h</p>
        <p className="mt-2 text-sm text-mute">
          Commission Fabrico de 10 % déjà déduite, avant vos cotisations et impôts. 1 h minimum par intervention. Le matériel vous est remboursé au centime. Le montant du devis est garanti sur la carte du client avant que vous commenciez.
        </p>
      </div>

      <section className="mt-10">
        <h2 className="text-xl font-bold">Pour commencer</h2>
        <ol className="mt-4 space-y-5">
          {[
            ['Vérifiez votre identité', 'Pièce d’identité et IBAN, en quelques minutes, sans quitter Fabrico.'],
            ['Montrez votre travail', 'Deux photos de réalisations par type de travaux pour débloquer les missions.'],
            ['Recevez les alertes', 'Vous choisissez votre zone, jusqu’à 100 km. Le premier qui accepte obtient la mission.'],
          ].map(([t, d], i) => (
            <li key={t} className="flex gap-4">
              <span className="display grid h-10 w-10 shrink-0 place-items-center rounded-full bg-hiviz text-night text-lg">{i + 1}</span>
              <div>
                <p className="font-semibold">{t}</p>
                <p className="text-sm text-mute">{d}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>
      </div>

      <Link href="/auth/signup?role=worker" className="btn-primary mt-10 sm:w-auto sm:px-8">Créer mon compte intervenant</Link>
      <p className="mt-4 text-sm">
        Déjà inscrit ? <Link href="/auth/login?role=worker&next=/handyman/dashboard" className="font-semibold text-plaster underline underline-offset-4">Se connecter</Link>
      </p>
      <p className="mt-8 text-xs text-mute">
        Uniquement des petits travaux à bas risque : pas de gros œuvre, de gaz, de tableau électrique ni de travaux en hauteur.
      </p>
    </Page>
  )
}
