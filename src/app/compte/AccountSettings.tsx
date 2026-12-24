'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import PasswordField from '@/components/auth/PasswordField'
import { PASSWORD_HELP, PASSWORD_RULE } from '@/lib/account'

const ROLE: Record<string, string> = { client: 'Compte particulier', worker: 'Compte intervenant', admin: 'Compte administrateur' }
type Note = { ok: boolean; text: string } | null

const Status = ({ note }: { note: Note }) =>
  note && <p role={note.ok ? 'status' : 'alert'} className={note.ok ? 'mt-3 text-sm font-semibold text-ok' : 'error'}>{note.text}</p>

export default function AccountSettings({ userId, email, name, role, newPassword }: {
  userId: string; email: string; name: string; role: string; newPassword: boolean
}) {
  const router = useRouter()
  const [fullName, setFullName] = useState(name)
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [busy, setBusy] = useState('')
  const [nameNote, setNameNote] = useState<Note>(null)
  const [passNote, setPassNote] = useState<Note>(null)
  const [endNote, setEndNote] = useState<Note>(null)
  const [newEmail, setNewEmail] = useState('')
  const [mailPass, setMailPass] = useState('')
  const [mailNote, setMailNote] = useState<Note>(null)
  const [deleting, setDeleting] = useState(false)
  const isAdmin = role === 'admin'

  async function saveEmail(e: React.FormEvent) {
    e.preventDefault()
    setBusy('email'); setMailNote(null)
    try {
      const res = await fetch('/api/account/email', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: newEmail, current: mailPass }) })
      const data = await res.json().catch(() => ({}))
      setMailNote(res.ok ? { ok: true, text: `Ouvrez le lien envoyé à ${newEmail.trim()}. L’adresse actuelle reste valable jusque-là.` } : { ok: false, text: data.message ?? 'Changement impossible. Réessayez.' })
    } catch { setMailNote({ ok: false, text: 'Pas de connexion internet. Réessayez.' }) }
    setBusy('')
  }

  async function saveName(e: React.FormEvent) {
    e.preventDefault()
    if (fullName.trim().length < 2) { setNameNote({ ok: false, text: 'Entrez votre prénom.' }); return }
    setBusy('name'); setNameNote(null)
    const { error } = await createClient().from('users').update({ full_name: fullName.trim() }).eq('id', userId)
    setBusy('')
    setNameNote(error ? { ok: false, text: 'Nom non enregistré. Réessayez.' } : { ok: true, text: 'Nom enregistré.' })
    router.refresh()
  }

  async function savePassword(e: React.FormEvent) {
    e.preventDefault()
    if (!PASSWORD_RULE.test(next)) { setPassNote({ ok: false, text: PASSWORD_HELP }); return }
    setBusy('pass'); setPassNote(null)
    try {
      const res = await fetch('/api/account/password', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ current, next }),
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok) { setCurrent(''); setNext('') }
      setPassNote(res.ok ? { ok: true, text: 'Mot de passe enregistré.' } : { ok: false, text: data.message ?? 'Enregistrement impossible. Réessayez.' })
    } catch { setPassNote({ ok: false, text: 'Pas de connexion internet. Réessayez.' }) }
    setBusy('')
  }

  async function closeOthers() {
    setBusy('others'); setEndNote(null)
    const { error } = await createClient().auth.signOut({ scope: 'others' })
    setBusy('')
    setEndNote(error ? { ok: false, text: 'Action impossible. Réessayez.' } : { ok: true, text: 'Vos autres appareils sont déconnectés.' })
  }

  async function remove() {
    if (!deleting) { setDeleting(true); setEndNote({ ok: false, text: 'La suppression est définitive. Touchez encore pour confirmer.' }); return }
    setDeleting(false)
    setBusy('delete'); setEndNote(null)
    try {
      const res = await fetch('/api/account/delete', { method: 'POST' })
      if (res.ok) { window.location.assign('/'); return }
      const data = await res.json().catch(() => ({}))
      setEndNote({ ok: false, text: data.message ?? 'Suppression impossible pour le moment.' })
    } catch { setEndNote({ ok: false, text: 'Pas de connexion internet. Réessayez.' }) }
    setBusy('')
  }

  const password = (
    <form onSubmit={savePassword} className={`sheet lg:row-span-2 ${newPassword ? '!border-hiviz' : ''}`} noValidate>
      <h2 className="text-lg font-bold">{newPassword ? 'Choisissez un nouveau mot de passe' : 'Mot de passe'}</h2>
      <p className="mt-1 text-sm text-mute">
        {newPassword
          ? 'Vous venez d’entrer avec un code : l’ancien mot de passe n’est pas demandé pendant 15 minutes.'
          : <>Vous utilisez Google et n’en avez pas, ou vous l’avez oublié ? <Link href="/auth/login?code=1" className="font-semibold text-plaster underline underline-offset-4">Choisissez-en un nouveau</Link>.</>}
      </p>
      <input type="email" name="email" autoComplete="username" value={email} readOnly hidden />
      {!newPassword && <PasswordField id="current" label="Mot de passe actuel" autoComplete="current-password" value={current} onChange={setCurrent} />}
      <PasswordField id="next" label="Nouveau mot de passe" autoComplete="new-password" value={next} onChange={setNext} help={PASSWORD_HELP} />
      <Status note={passNote} />
      <button className="btn-dark mt-4" disabled={!!busy}>{busy === 'pass' ? 'Enregistrement…' : 'Enregistrer le mot de passe'}</button>
    </form>
  )

  return (
    <div>
      <h1 className="display text-4xl lg:text-5xl">{isAdmin ? 'Mes accès' : 'Mon compte'}</h1>
      <p className="mt-2 break-words text-mute">{email} <span aria-hidden>·</span> {ROLE[role] ?? ROLE.client}</p>

      <div className="mt-6 grid items-start gap-4 lg:mt-9 lg:grid-cols-2 lg:grid-rows-[auto_1fr] lg:gap-6">
      {newPassword && password}

      {isAdmin ? (
      <form onSubmit={saveEmail} className="sheet" noValidate>
        <h2 className="text-lg font-bold">Adresse de connexion</h2>
        <p className="mt-1 text-sm text-mute">Choisissez d’abord un mot de passe : le bouton Google ne marchera qu’avec un compte Google portant la nouvelle adresse.</p>
        <label htmlFor="new-email" className="label mt-4">Nouvelle adresse e-mail</label>
        <input id="new-email" type="email" className="field" autoComplete="email" maxLength={254} value={newEmail} onChange={(e) => { setNewEmail(e.target.value); setMailNote(null) }} />
        <div className="mt-4"><PasswordField id="mail-pass" label="Votre mot de passe" autoComplete="current-password" value={mailPass} onChange={setMailPass} /></div>
        <Status note={mailNote} />
        <button className="btn-dark mt-4" disabled={!!busy || !newEmail.trim()}>{busy === 'email' ? 'Envoi…' : 'Changer l’adresse'}</button>
      </form>
      ) : (
      <form onSubmit={saveName} className="sheet" noValidate>
        <h2 className="text-lg font-bold">Votre nom</h2>
        <p className="mt-1 text-sm text-mute">Visible par la personne avec qui vous avez une intervention.</p>
        <label htmlFor="name" className="label mt-4">Prénom et nom</label>
        <input id="name" className="field" autoComplete="name" maxLength={60} value={fullName} onChange={(e) => setFullName(e.target.value)} />
        <Status note={nameNote} />
        <button className="btn-dark mt-4" disabled={!!busy}>{busy === 'name' ? 'Enregistrement…' : 'Enregistrer le nom'}</button>
      </form>
      )}

      {!newPassword && password}

      <section className="sheet">
        <h2 className="text-lg font-bold">Session</h2>
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <form action="/auth/signout" method="post"><button className="btn-ghost">Me déconnecter</button></form>
          <button className="btn-ghost" disabled={!!busy} onClick={closeOthers}>{busy === 'others' ? 'Un instant…' : 'Fermer mes autres appareils'}</button>
        </div>
        {!isAdmin && <>
        <a href="/api/account/export" download className="btn-ghost mt-2">Télécharger mes données</a>
        <button className="mt-4 min-h-11 text-sm font-semibold text-alert underline underline-offset-4" disabled={!!busy} onClick={remove}>
          {busy === 'delete' ? 'Suppression…' : deleting ? 'Oui, supprimer définitivement' : 'Supprimer mon compte'}
        </button>
        </>}
        <Status note={endNote} />
      </section>
      </div>
    </div>
  )
}
