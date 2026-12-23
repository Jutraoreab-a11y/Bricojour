import Page from '@/components/Page'

const FACTS = [
  ['Un tarif clair', '25 € de l’heure de main-d’œuvre, frais affichés avant de payer.'],
  ['Argent protégé', 'Fabrico garde le paiement jusqu’à ce que vous confirmiez que tout est OK.'],
  ['Tout au même endroit', 'Demandes, messages et paiements, sur téléphone comme sur ordinateur.'],
]

/** Formulaire seul sur téléphone ; sur ordinateur, le rappel du service à côté. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <Page>
      <div className="mx-auto max-w-md lg:grid lg:max-w-none lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)] lg:items-start lg:gap-20">
        <aside className="hidden overflow-hidden rounded-[24px] border border-line bg-surface lg:sticky lg:top-28 lg:block">
          <div className="tape h-7" aria-hidden />
          <div className="p-10">
            <p className="display text-[2.6rem]">Vos petits travaux, sans devis ni attente.</p>
            <ul className="mt-9 space-y-6">
              {FACTS.map(([t, d]) => (
                <li key={t} className="border-l-4 border-hiviz pl-5">
                  <p className="text-lg font-bold">{t}</p>
                  <p className="mt-0.5 text-mute">{d}</p>
                </li>
              ))}
            </ul>
          </div>
        </aside>
        <div>{children}</div>
      </div>
    </Page>
  )
}
