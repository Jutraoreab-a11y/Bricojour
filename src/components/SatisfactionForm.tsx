'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { missionAction } from '@/components/ActionButton'

const LEVELS = [
  { id: 'tres_bien', label: 'Très bien', hint: 'Tout est réparé, je suis content.' },
  { id: 'assez_bon', label: 'Assez bon', hint: 'Le travail est fait, quelques détails.' },
  { id: 'insatisfait', label: 'Insatisfait', hint: 'Il y a un problème : le paiement est suspendu.' },
] as const

/** Fin des travaux : un avis satisfait crée le code, un avis insatisfait gèle l'argent. */
export default function SatisfactionForm({ missionId }: { missionId: string }) {
  const router = useRouter()
  const [level, setLevel] = useState<(typeof LEVELS)[number]['id'] | null>(null)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const bad = level === 'insatisfait'

  return (
    <form className="sheet" noValidate onSubmit={async (e) => {
      e.preventDefault()
      if (!level) return
      if (bad && text.trim().length < 10) { setError('Expliquez le problème en quelques mots.'); return }
      setBusy(true); setError('')
      const r = bad
        ? await missionAction(missionId, 'dispute', { reason: text.trim() })
        : await missionAction(missionId, 'confirm', { level, comment: text.trim() })
      setBusy(false)
      if (!r.ok) { setError(r.message ?? 'Réponse non enregistrée.'); return }
      router.refresh()
    }}>
      <div className="space-y-2" role="radiogroup" aria-label="Votre avis">
        {LEVELS.map((l) => {
          const on = level === l.id
          return (
            <button key={l.id} type="button" role="radio" aria-checked={on} onClick={() => { setLevel(l.id); setError('') }}
              className={`flex min-h-16 w-full items-center gap-4 rounded-[16px] border-2 px-4 py-3 text-left ${on ? (l.id === 'insatisfait' ? 'border-alert bg-alert/10' : 'border-hiviz bg-hiviz/10') : 'border-line hover:border-mute'}`}>
              <span aria-hidden className={`h-5 w-5 shrink-0 rounded-full border-2 ${on ? (l.id === 'insatisfait' ? 'border-alert bg-alert' : 'border-hiviz bg-hiviz') : 'border-mute'}`} />
              <span><span className="block font-bold">{l.label}</span><span className="text-sm text-mute">{l.hint}</span></span>
            </button>
          )
        })}
      </div>
      {level && (
        <>
          <label htmlFor="avis" className="label mt-4">{bad ? 'Que s’est-il passé ?' : 'Un mot sur l’intervention (facultatif)'}</label>
          <textarea id="avis" className="field" rows={3} maxLength={1000} value={text} onChange={(e) => { setText(e.target.value); setError('') }} />
          <p className="mt-2 text-sm text-mute">{bad
            ? 'Rien n’est payé à l’intervenant le temps que notre équipe examine la situation.'
            : 'Vous recevez un code à 4 chiffres. Quand l’intervenant le saisit, votre carte est débitée : vérifiez bien le travail avant.'}</p>
        </>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      <button className={`${bad ? 'btn-dark' : 'btn-primary'} mt-4`} disabled={!level || busy}>{busy ? 'Un instant…' : bad ? 'Signaler le problème' : 'C’est réalisé : obtenir mon code'}</button>
    </form>
  )
}
