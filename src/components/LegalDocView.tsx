import { LEGAL_DOCS, TERMS_VERSION, type LegalParagraph } from '@/lib/legal'
import Link from 'next/link'
import { getCompany, insuranceActive, type Company } from '@/lib/launch'

const TOKEN = /\{\{(\w+)\}\}/g

/** Retire les passages [[ ... ]] dont une information n'est pas renseignée. */
function resolveOptional(text: string, company: Company) {
  return text.replace(/\[\[(.*?)\]\]/g, (_, inner: string) => {
    const keys = [...inner.matchAll(TOKEN)].map((m) => m[1] as keyof Company)
    return keys.every((k) => company[k]) ? inner : ''
  })
}

/** Remplace {{cle}} par l'information société ; une information manquante est signalée sobrement. */
function Fill({ text, company }: { text: string; company: Company }) {
  const parts = resolveOptional(text, company).split(/(\{\{\w+\}\})/g)
  return (
    <>
      {parts.map((part, i) => {
        const m = part.match(/^\{\{(\w+)\}\}$/)
        if (!m) return part
        const value = company[m[1] as keyof Company]
        if (!value && (m[1] === 'email' || m[1] === 'dpo')) return <Link key={i} href="/aide" className="underline">la page Aide et contact</Link>
        return value
          ? <span key={i}>{value}</span>
          : <em key={i} className="text-mute">(en cours de publication)</em>
      })}
    </>
  )
}

export default function LegalDocView({ doc }: { doc: keyof typeof LEGAL_DOCS }) {
  const d = LEGAL_DOCS[doc]
  const company = getCompany()
  const insured = insuranceActive()

  const visible = (p: LegalParagraph) =>
    typeof p === 'object' && !Array.isArray(p) ? (p.when === 'insured') === insured : true

  return (
    <article className="pb-6">
      <h1 className="display text-3xl">{d.title}</h1>
      <p className="mt-2 text-sm text-mute">Version du {new Date(TERMS_VERSION).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
      {d.sections.map((s) => (
        <section key={s.h} className="mt-7">
          <h2 className="text-lg font-bold">{s.h}</h2>
          {s.p.filter(visible).map((p, i) => {
            if (Array.isArray(p)) {
              return (
                <ul key={i} className="mt-2 list-disc space-y-1 pl-5 text-[15px] leading-relaxed">
                  {p.map((li) => <li key={li}><Fill text={li} company={company} /></li>)}
                </ul>
              )
            }
            const text = typeof p === 'string' ? p : p.text
            if (!resolveOptional(text, company).trim()) return null
            return <p key={i} className="mt-2 text-[15px] leading-relaxed"><Fill text={text} company={company} /></p>
          })}
        </section>
      ))}
    </article>
  )
}
