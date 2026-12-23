import Link from 'next/link'
import { APP_NAME } from '@/lib/config'
import Logo from '@/components/Logo'
import { getPlatformRating } from '@/lib/catalog'
import { LEGAL_LINKS } from '@/components/LegalFooter'
import PrelaunchBanner from '@/components/PrelaunchBanner'
import LandingAccount from '@/components/LandingAccount'
import { bookingsOpen, insuranceActive } from '@/lib/launch'
import { clientPrice, formatEuros } from '@/lib/money'
import Promesse from '@/components/Promesse'

// Page publique : aucune connexion requise, rendue en statique et rafraîchie toutes les 10 min.
export const revalidate = 600

const RATE = 2500

const SERVICES = [
  { slug: 'plomberie-surface', name: 'Plomberie de surface', examples: 'Joint, siphon, flexible, robinet', Icon: DropIcon },
  { slug: 'fixation-montage', name: 'Fixation et montage', examples: 'Meuble, étagère, tringle, support TV', Icon: DrillIcon },
  { slug: 'electricite-cosmetique', name: 'Électricité cosmétique', examples: 'Luminaire, prise, interrupteur à l’identique', Icon: BulbIcon },
  { slug: 'sols-parquet', name: 'Sols et parquet', examples: 'Lame décollée, plinthe, petite réparation', Icon: FloorIcon },
]

const STEPS = [
  { title: 'Décrivez le problème', text: 'Quelques mots, une photo si vous voulez, votre adresse. Le prix estimé s’affiche avant de payer.' },
  { title: 'Un intervenant proche accepte', text: 'Vous échangez avec lui dans l’application jusqu’à son arrivée.' },
  { title: 'Vous validez, il est payé', text: 'Vous contrôlez les heures et le matériel. Votre carte n’est débitée qu’à ce moment.' },
]

const CLIENT_BENEFITS = [
  { title: 'Votre argent est protégé', text: 'Le montant est bloqué à la réservation, puis débité seulement après votre validation.', Icon: ShieldIcon },
  { title: 'Pas de devis à attendre', text: 'Un tarif horaire fixe, le même pour tous les travaux.', Icon: TagIcon },
  { title: 'Des points à chaque intervention', text: '1 € payé = 1 point. Dès 100 points, −10 % sur la suivante.', Icon: GiftIcon },
]

const PRO_BENEFITS = [
  { title: 'Versé dès la validation', text: `${(RATE * 0.8) / 100} € net par heure, commission déduite. Le matériel est remboursé au centime.`, Icon: CoinsIcon },
  { title: 'Libre de vos horaires', text: 'Vous passez disponible quand vous voulez et choisissez vos missions.', Icon: SlidersIcon },
  { title: 'Un décompte clair', text: 'Chaque heure, la commission et le matériel sont détaillés.', Icon: ReceiptIcon },
]

const FAQ = [
  { q: 'Quand ma carte est-elle débitée ?', a: 'Après votre validation de l’intervention. À la réservation, un montant maximum est seulement bloqué.' },
  { q: 'Et si personne n’accepte ma demande ?', a: 'Sans réponse au bout de 4 heures, la demande est annulée et le montant bloqué est libéré.' },
  { q: 'Et si le travail ne me convient pas ?', a: 'Signalez un problème au lieu de valider : le paiement reste suspendu le temps que notre équipe examine la situation.' },
  { q: 'Quels travaux ne sont pas proposés ?', a: 'Le gros œuvre, le gaz, le tableau électrique et les travaux en hauteur.' },
]

export default async function Landing() {
  const rating = await getPlatformRating()
  const insured = insuranceActive()
  const book = bookingsOpen() ? 'Réserver une intervention' : 'Estimer mon intervention'

  return (
    <div className="min-h-dvh overflow-x-clip">
      <PrelaunchBanner />
      <header className="sticky top-0 z-30 border-b border-line bg-concrete/90 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-4 px-5 lg:px-10">
          <Link href="/" aria-label={`${APP_NAME}, accueil`}><Logo size={30} textClassName="text-lg sm:text-xl" /></Link>
          <nav className="flex items-center gap-1 text-sm font-semibold sm:gap-2" aria-label="Compte">
            <Link href="/pricing" className="hidden min-h-11 items-center rounded-full px-3 text-mute hover:text-ink md:inline-flex">Tarifs</Link>
            <LandingAccount />
          </nav>
        </div>
      </header>

      <main>
        <section className="mx-auto grid max-w-[1200px] gap-12 px-5 pb-20 pt-12 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] lg:items-center lg:gap-16 lg:px-10 lg:pb-28 lg:pt-20">
          <div>
            <h1 className="display text-[clamp(2.6rem,5.2vw,4.75rem)]">Cassé ce matin, réparé aujourd’hui.</h1>
            <p className="mt-6 max-w-[34rem] text-lg text-mute lg:text-xl">
              La fuite sous l’évier, l’étagère à fixer, la prise qui pend : un bricoleur vérifié passe chez vous dans la journée, à {RATE / 100} € de l’heure.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link href="/reserver" className="btn-primary sm:w-auto sm:px-8">{book}</Link>
              <Link href="/intervenant" className="btn-ghost sm:w-auto sm:px-8">Proposer mes services</Link>
            </div>
            <ul className="mt-7 flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold text-mute" aria-label="Nos garanties">
              {[
                { label: 'Débité après validation', Icon: ShieldIcon },
                { label: 'Intervenants vérifiés', Icon: BadgeIcon },
                ...(insured ? [{ label: 'Assurance RC Pro', Icon: UmbrellaIcon }] : []),
              ].map(({ label, Icon }) => (
                <li key={label} className="inline-flex items-center gap-2"><Icon className="h-5 w-5 text-hiviz" />{label}</li>
              ))}
            </ul>
          </div>
          <Example />
        </section>

        <Promesse />

        <section className="mx-auto max-w-[1200px] px-5 py-16 lg:px-10 lg:py-24" aria-labelledby="services-title">
          <h2 id="services-title" className="display text-3xl lg:text-[2.6rem]">Qu’est-ce qui est cassé ?</h2>
          <p className="mt-3 max-w-[38rem] text-lg text-mute">Choisissez, vous voyez le prix avant de laisser vos coordonnées.</p>
          <ul className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {SERVICES.map(({ slug, name, examples, Icon }) => (
              <li key={slug}>
                <Link href={`/reserver?c=${slug}`} className="group flex h-full flex-col rounded-[24px] border border-line bg-surface p-5 transition-colors hover:border-hiviz">
                  <span className="grid h-12 w-12 place-items-center rounded-full bg-raised text-hiviz"><Icon className="h-6 w-6" /></span>
                  <span className="mt-5 text-lg font-bold">{name}</span>
                  <span className="mt-1 flex-1 text-mute">{examples}</span>
                  <span className="mt-5 font-bold">{RATE / 100} €/h <span className="text-sm font-normal text-mute">+ 20 % de frais</span></span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section className="border-y border-line bg-surface" aria-labelledby="steps-title">
          <div className="mx-auto max-w-[1200px] px-5 py-16 lg:px-10 lg:py-20">
            <h2 id="steps-title" className="display text-3xl lg:text-[2.6rem]">Trois étapes, sans appel ni devis.</h2>
            <ol className="mt-10 grid gap-9 lg:grid-cols-3 lg:gap-12">
              {STEPS.map((s, i) => (
                <li key={s.title}>
                  <span className="display grid h-14 w-14 place-items-center rounded-full bg-hiviz text-2xl text-night">{i + 1}</span>
                  <h3 className="mt-5 text-xl font-bold">{s.title}</h3>
                  <p className="mt-2 text-mute">{s.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="mx-auto max-w-[1200px] px-5 py-16 lg:px-10 lg:py-24" aria-labelledby="benefits-title">
          <h2 id="benefits-title" className="display max-w-[40rem] text-3xl lg:text-[2.6rem]">Juste pour celui qui répare comme pour celui qui fait réparer.</h2>
          <div className="mt-10 grid gap-5 lg:grid-cols-2">
            <BenefitColumn title="Vous faites réparer" items={CLIENT_BENEFITS} cta={{ href: '/reserver', label: book }} main />
            <BenefitColumn title="Vous réparez" items={PRO_BENEFITS} cta={{ href: '/auth/signup?role=worker', label: 'Devenir intervenant' }} />
          </div>
          <div className="mt-5 flex items-center gap-5 rounded-[24px] border border-line p-6 lg:p-8">
            <p className="display shrink-0 text-5xl tabular-nums text-hiviz">{rating ? rating.avg.toFixed(1).replace('.', ',') : '4/5'}</p>
            <p className="text-mute">
              {rating
                ? <><strong className="block text-ink">Note moyenne des intervenants</strong>Sur {rating.count} avis, tous laissés après une intervention payée.</>
                : <><strong className="block text-ink">Note minimale exigée</strong>Chaque avis vient d’une intervention payée. Sous 4/5 de moyenne, un intervenant est suspendu.</>}
            </p>
          </div>
        </section>

        <section className="border-t border-line bg-surface" aria-labelledby="faq-title">
          <div className="mx-auto grid max-w-[1200px] gap-8 px-5 py-16 lg:grid-cols-[minmax(0,0.7fr)_minmax(0,1.3fr)] lg:px-10 lg:py-20">
            <div>
              <h2 id="faq-title" className="display text-3xl lg:text-[2.6rem]">Avant de vous lancer</h2>
              <p className="mt-3 text-mute">Le détail des frais, côté particulier comme côté intervenant, est public.</p>
              <Link href="/pricing" className="mt-3 inline-flex min-h-11 items-center font-semibold text-plaster underline underline-offset-4">Voir les tarifs</Link>
            </div>
            <div className="divide-y divide-line border-y border-line">
              {FAQ.map((f) => (
                <details key={f.q} className="group">
                  <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 py-4 text-lg font-bold [&::-webkit-details-marker]:hidden">
                    {f.q}<span aria-hidden className="text-2xl font-normal text-hiviz transition-transform group-open:rotate-45">+</span>
                  </summary>
                  <p className="pb-5 pr-10 text-mute">{f.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="bg-hiviz text-night">
          <div className="tape h-6" aria-hidden />
          <div className="mx-auto flex max-w-[1200px] flex-col gap-7 px-5 py-14 lg:flex-row lg:items-center lg:justify-between lg:px-10 lg:py-16">
            <h2 className="display max-w-[36rem] text-4xl lg:text-5xl">On répare quoi aujourd’hui ?</h2>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Link href="/reserver" className="btn bg-night text-ink hover:bg-concrete sm:w-auto sm:px-8">{book}</Link>
              <Link href="/auth/signup" className="btn border-2 border-night sm:w-auto sm:px-8">Créer un compte</Link>
            </div>
          </div>
        </section>
      </main>

      <footer>
        <div className="mx-auto flex max-w-[1200px] flex-col gap-6 px-5 py-10 lg:flex-row lg:items-start lg:justify-between lg:px-10">
          <div className="max-w-[26rem]">
            <Logo size={28} textClassName="text-lg" />
            <p className="mt-2 text-sm text-mute">Place de marché de petits travaux le jour même.</p>
          </div>
          <nav aria-label="Informations légales" className="grid grid-cols-2 gap-x-8 text-sm sm:flex sm:flex-wrap sm:gap-x-6">
            {LEGAL_LINKS.map((l) => (
              <Link key={l.href} href={l.href} className="inline-flex min-h-11 items-center font-semibold text-mute underline-offset-4 hover:text-ink hover:underline">{l.label}</Link>
            ))}
          </nav>
        </div>
        <p className="mx-auto max-w-[1200px] px-5 pb-[calc(env(safe-area-inset-bottom)+32px)] text-xs text-mute lg:px-10">© {new Date().getFullYear()} {APP_NAME}</p>
      </footer>
    </div>
  )
}

/** Bon d'intervention d'exemple, calculé avec les vrais tarifs. */
function Example() {
  const p = clientPrice(RATE, 1)
  return (
    <aside aria-label="Exemple de bon d’intervention" className="mx-auto w-full max-w-[25rem] rotate-[-2.5deg] overflow-hidden rounded-[24px] bg-hiviz text-night shadow-[0_30px_70px_-20px_rgba(0,0,0,0.7)] lg:rotate-[3deg]">
      <div className="tape h-7" aria-hidden />
      <div className="p-6 sm:p-7">
        <p className="text-sm font-semibold">Exemple de demande</p>
        <p className="display mt-2 text-3xl">Fuite sous l’évier</p>
        <p className="mt-2 font-semibold">Dès que possible, 1 heure prévue</p>
        <dl className="mt-6 space-y-2 border-t-2 border-dashed border-night/40 pt-5">
          <div className="flex justify-between gap-4"><dt>Main-d’œuvre</dt><dd className="font-semibold tabular-nums">{formatEuros(p.labor)}</dd></div>
          <div className="flex justify-between gap-4"><dt>Frais de service</dt><dd className="font-semibold tabular-nums">{formatEuros(p.serviceFee)}</dd></div>
          <div className="flex items-baseline justify-between gap-4 pt-2"><dt className="font-bold">Total estimé</dt><dd className="display text-4xl tabular-nums">{formatEuros(p.total)}</dd></div>
        </dl>
        <p className="mt-5 flex items-center gap-2 rounded-full bg-night px-4 py-2.5 text-sm font-semibold text-ink"><ShieldIcon className="h-5 w-5 shrink-0 text-hiviz" />Débité après votre validation</p>
      </div>
    </aside>
  )
}

function BenefitColumn({ title, items, cta, main }: {
  title: string
  items: { title: string; text: string; Icon: (p: { className?: string }) => React.ReactElement }[]
  cta: { href: string; label: string }
  main?: boolean
}) {
  return (
    <div className="flex flex-col rounded-[24px] border border-line bg-surface p-6 lg:p-8">
      <h3 className="display text-2xl">{title}</h3>
      <ul className="mt-6 flex-1 space-y-5">
        {items.map(({ title: t, text, Icon }) => (
          <li key={t} className="flex gap-4">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-raised text-hiviz"><Icon className="h-5 w-5" /></span>
            <span><span className="block font-bold">{t}</span><span className="mt-0.5 block text-mute">{text}</span></span>
          </li>
        ))}
      </ul>
      <Link href={cta.href} className={`mt-8 ${main ? 'btn-primary' : 'btn-ghost'}`}>{cta.label}</Link>
    </div>
  )
}

/* Icônes au trait, dessinées pour le site */
type IconProps = { className?: string }
const svg = (className: string | undefined, children: React.ReactNode) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
    {children}
  </svg>
)
function DropIcon({ className }: IconProps) { return svg(className, <><path d="M12 3c3.5 4.2 6 7.4 6 10.6A6 6 0 0 1 6 13.6C6 10.4 8.5 7.2 12 3z" /><path d="M9.5 14.5a2.6 2.6 0 0 0 2.5 2.4" /></>) }
function DrillIcon({ className }: IconProps) { return svg(className, <><path d="M4 7h11l2 2.5L15 12H4z" /><path d="M17 9.5h4" /><path d="M7 12l-1.5 8h4L11 12" /></>) }
function BulbIcon({ className }: IconProps) { return svg(className, <><path d="M9 17h6M10 20.5h4" /><path d="M12 3.5a5.5 5.5 0 0 0-3.2 10c.8.6 1.2 1.4 1.2 2.3V17h4v-1.2c0-.9.4-1.7 1.2-2.3A5.5 5.5 0 0 0 12 3.5z" /></>) }
function ShieldIcon({ className }: IconProps) { return svg(className, <><path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6l8-3z" /><path d="M8.5 12l2.5 2.5 4.5-5" /></>) }
function TagIcon({ className }: IconProps) { return svg(className, <><path d="M3 12V4h8l9.5 9.5-8 8z" /><circle cx="7.5" cy="8.5" r="1.4" /></>) }
function BadgeIcon({ className }: IconProps) { return svg(className, <><circle cx="12" cy="9" r="5.5" /><path d="M9.5 9l1.8 1.8L14.8 7.3" /><path d="M8.5 13.8L7 21l5-2.5 5 2.5-1.5-7.2" /></>) }
function UmbrellaIcon({ className }: IconProps) { return svg(className, <><path d="M3 12a9 9 0 0 1 18 0z" /><path d="M12 12v6.5a2 2 0 0 1-4 0" /></>) }
function CoinsIcon({ className }: IconProps) { return svg(className, <><ellipse cx="9" cy="7" rx="5.5" ry="2.5" /><path d="M3.5 7v4c0 1.4 2.5 2.5 5.5 2.5s5.5-1.1 5.5-2.5V7" /><path d="M9.5 16.3c.8.1 1.6.2 2.5.2 3 0 5.5-1.1 5.5-2.5" /><path d="M3.5 11v4c0 1.4 2.5 2.5 5.5 2.5" /><path d="M17.5 10v8c0 1.4-2.5 2.5-5.5 2.5" /></>) }
function SlidersIcon({ className }: IconProps) { return svg(className, <><path d="M5 4v16M12 4v16M19 4v16" /><circle cx="5" cy="15" r="2" fill="currentColor" /><circle cx="12" cy="8" r="2" fill="currentColor" /><circle cx="19" cy="13" r="2" fill="currentColor" /></>) }
function GiftIcon({ className }: IconProps) { return svg(className, <><rect x="3.5" y="9" width="17" height="11" rx="1.5" /><path d="M3 9h18v3.5H3zM12 9v11" /><path d="M12 9c-1.5-3.5-5-4-5.5-2S9 9 12 9zM12 9c1.5-3.5 5-4 5.5-2S15 9 12 9z" /></>) }
function ReceiptIcon({ className }: IconProps) { return svg(className, <><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6M9 12h6M9 16h3" /></>) }
function FloorIcon({ className }: IconProps) { return svg(className, <><path d="M3.5 5h17v14h-17z" /><path d="M3.5 9.7h17M3.5 14.3h17M9 5v4.700M15 9.700v4.600M8 14.300V19" /></>) }
