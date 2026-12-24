'use client'

import { useState } from 'react'

const SUBJECTS = ['Une intervention', 'Un paiement', 'Mon compte bloqué ou suspendu', 'Un contenu ou une personne à signaler', 'Mes données personnelles', 'Autre question']

export default function ContactForm({ email }: { email: string | null }) {
  const [values, setValues] = useState({ email: email ?? '', subject: SUBJECTS[0], message: '', website: '' })
  const [state, setState] = useState<'idle' | 'busy' | 'sent'>('idle')
  const [error, setError] = useState('')
  const set = (k: keyof typeof values) => (e: { target: { value: string } }) => { setValues((v) => ({ ...v, [k]: e.target.value })); setError('') }

  if (state === 'sent') return <p className="sheet mt-6 font-semibold text-ok" role="status">Message envoyé. Nous répondons à {values.email}.</p>
  return (
    <form className="sheet mt-6" noValidate onSubmit={async (e) => {
      e.preventDefault()
      setState('busy'); setError('')
      const res = await fetch('/api/support', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(values) }).catch(() => null)
      if (res?.ok) { setState('sent'); return }
      setState('idle')
      setError((await res?.json().catch(() => null))?.message ?? 'Pas de connexion internet. Réessayez.')
    }}>
      <label className="label" htmlFor="aide-email">Votre e-mail</label>
      <input id="aide-email" type="email" className="field" autoComplete="email" maxLength={254} value={values.email} readOnly={!!email} onChange={set('email')} />
      <label className="label mt-4" htmlFor="aide-sujet">Sujet</label>
      <select id="aide-sujet" className="field" value={values.subject} onChange={set('subject')}>{SUBJECTS.map((s) => <option key={s}>{s}</option>)}</select>
      <label className="label mt-4" htmlFor="aide-message">Votre message</label>
      <textarea id="aide-message" className="field" rows={6} maxLength={3000} value={values.message} onChange={set('message')} />
      <div className="hidden" aria-hidden><label>Site web<input tabIndex={-1} autoComplete="off" value={values.website} onChange={set('website')} /></label></div>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn-primary mt-5" disabled={state === 'busy'}>{state === 'busy' ? 'Envoi…' : 'Envoyer'}</button>
    </form>
  )
}
