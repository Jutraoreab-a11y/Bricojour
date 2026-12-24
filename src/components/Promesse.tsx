// Les 4 problèmes, juste après le héros : ce que veut le client, ses chances seul,
// le délai, les sacrifices, et la réponse de Fabrico à chacun.
const CARDS = [
  { t: 'Ce que vous voulez', p: 'La fuite, l’étagère ou la prise réglée, aujourd’hui.', r: 'Vous demandez un bricoleur pour le jour même, en quelques minutes.' },
  { t: 'Vos chances d’y arriver seul', p: 'Trouver au pied levé un bricoleur disponible et sérieux : presque impossible.', r: 'L’identité et les réalisations de chacun sont contrôlées avant sa première mission.' },
  { t: 'Le délai', p: 'Des devis, des relances, plusieurs jours d’attente.', r: 'Votre demande part tout de suite aux intervenants proches.' },
  { t: 'Les sacrifices', p: 'Un prix flou et une journée bloquée à attendre.', r: 'Un tarif horaire fixe, et vous payez une fois le travail fait.' },
]

export default function Promesse() {
  return (
    <section className="border-y border-line bg-surface" aria-labelledby="promesse-title">
      <div className="mx-auto max-w-[1200px] px-5 py-16 lg:px-10 lg:py-20">
        <h2 id="promesse-title" className="display max-w-[44rem] text-3xl lg:text-[2.6rem]">Ce que vous voulez, et ce que ça coûte d’y arriver seul.</h2>
        <ul className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {CARDS.map((c) => (
            <li key={c.t} className="flex flex-col overflow-hidden rounded-[24px] border border-line bg-concrete">
              <div className="flex-1 p-5">
                <h3 className="text-lg font-bold">{c.t}</h3>
                <p className="mt-2 text-mute">{c.p}</p>
              </div>
              <p className="bg-raised p-5"><strong className="block text-hiviz">Avec Fabrico</strong>{c.r}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
