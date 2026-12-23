'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { EMAIL_RULE, PASSWORD_HELP, PASSWORD_RULE } from '@/lib/account'
import PasswordField from './PasswordField'

type Role = 'client' | 'worker'
type AuthFailure = { status?: number; code?: string }

const supabaseReady = () => !!process.env.NEXT_PUBLIC_SUPABASE_URL && !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

/** Mêmes messages que l'adresse ait un compte ou non. */
function explain(e: AuthFailure, otherwise: string) {
  if (e.status === 429 || e.code?.startsWith('over_')) return 'Trop de tentatives. Patientez un peu avant de réessayer.'
  if (!e.status || e.status >= 500) return 'La connexion est indisponible pour le moment. Réessayez dans un instant.'
  return otherwise
}

/** Inscription et connexion : e-mail et mot de passe, code reçu par e-mail, ou Google. */
export default function AuthForm({ mode, next, initialRole, linkError, startWithCode }: {
  mode: 'login' | 'signup'
  next?: string
  initialRole: Role
  linkError?: boolean
  startWithCode?: boolean
}) {
  const isSignup = mode === 'signup'
  const [role, setRole] = useState<Role>(initialRole)
  const [step, setStep] = useState<'form' | 'code'>('form')
  const [byCode, setByCode] = useState(!!startWithCode)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [accepted, setAccepted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [wait, setWait] = useState(0)
  const [error, setError] = useState(linkError ? 'Ce lien a expiré ou a été ouvert sur un autre appareil. Demandez un code.' : '')

  useEffect(() => {
    if (wait <= 0) return
    const t = setTimeout(() => setWait(wait - 1), 1000)
    return () => clearTimeout(t)
  }, [wait])

  const mail = email.trim().toLowerCase()
  const target = next && /^\/(?![/\\])/.test(next) ? next : '/espace'
  const callback = () => {
    const back = new URLSearchParams({ next: target })
    if (isSignup && role === 'worker') back.set('role', 'worker')
    return `${window.location.origin}/auth/callback?${back}`
  }
  // Chargement complet : le serveur relit la session et affiche directement l'espace.
  const enter = (to = target) => window.location.assign(to)

  function toCodeStep() { setStep('code'); setCode(''); setWait(60) }

  async function sendCode() {
    const { error: err } = await createClient().auth.signInWithOtp({ email: mail, options: { shouldCreateUser: false, emailRedirectTo: callback() } })
    const text = err ? explain(err, '') : ''
    if (text) { setError(text); return }
    toCodeStep()
  }

  async function run() {
    const auth = createClient().auth
    if (step === 'code') {
      const { error: err } = await auth.verifyOtp({ email: mail, token: code, type: 'email' })
      if (err) { setError(explain(err, 'Code incorrect ou expiré.')); return }
      if (isSignup && role === 'worker') await fetch('/api/account/role', { method: 'POST' }).catch(() => {})
      enter(!isSignup && byCode ? '/compte?mdp=1' : target)
      return
    }
    if (isSignup && name.trim().length < 2) { setError('Entrez votre prénom.'); return }
    if (!EMAIL_RULE.test(mail)) { setError('Entrez une adresse e-mail valide.'); return }
    if (isSignup) {
      if (!PASSWORD_RULE.test(password)) { setError(`Mot de passe : ${PASSWORD_HELP}`); return }
      if (!accepted) { setError('Cochez la case pour accepter les conditions.'); return }
      const { data, error: err } = await auth.signUp({
        email: mail, password,
        options: { emailRedirectTo: callback(), data: { full_name: name.trim(), role } },
      })
      // Adresse déjà inscrite : on envoie un code de connexion, sans le révéler à l'écran.
      if (err?.code === 'user_already_exists') { await sendCode(); return }
      if (err) { setError(explain(err, 'Inscription impossible pour le moment.')); return }
      if (data.session) { enter(); return }
      toCodeStep()
      return
    }
    if (byCode) { await sendCode(); return }
    if (!password) { setError('Entrez votre mot de passe.'); return }
    const { error: err } = await auth.signInWithPassword({ email: mail, password })
    if (!err) { enter(); return }
    if (err.code === 'email_not_confirmed') { await sendCode(); return }
    setError(explain(err, 'E-mail ou mot de passe incorrect.'))
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    if (!supabaseReady()) { setError('La connexion n’est pas encore configurée sur cet environnement.'); return }
    setBusy(true); setError('')
    try { await run() } catch { setError('Pas de connexion internet. Réessayez.') } finally { setBusy(false) }
  }

  async function withGoogle() {
    setError('')
    if (!supabaseReady()) { setError('La connexion n’est pas encore configurée sur cet environnement.'); return }
    setBusy(true)
    const { error: err } = await createClient().auth.signInWithOAuth({ provider: 'google', options: { redirectTo: callback() } })
    if (err) { setBusy(false); setError('Connexion Google impossible pour le moment. Réessayez.') }
  }

  const alert = error && <p className="error" role="alert">{error}</p>
  const params = new URLSearchParams()
  if (next) params.set('next', next)
  if (role === 'worker') params.set('role', 'worker')
  const switchHref = `${isSignup ? '/auth/login' : '/auth/signup'}${params.size ? `?${params}` : ''}`

  if (step === 'code') {
    return (
      <form onSubmit={submit} noValidate>
        <h1 className="display text-4xl">Votre code</h1>
        <p className="mt-3 text-mute">
          Si <strong className="break-words text-ink">{mail}</strong> peut recevoir un code, il vient de partir. Pensez à regarder les indésirables.
        </p>
        <div className="sheet mt-6">
          <label htmlFor="code" className="label">Code à 6 chiffres</label>
          <input id="code" autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            className="field display !py-4 text-center !text-3xl tabular-nums tracking-[0.35em]" />
          {alert}
          <button className="btn-primary mt-5" disabled={busy || code.length < 6}>{busy ? 'Vérification…' : 'Entrer dans mon espace'}</button>
          <div className="mt-3 flex flex-wrap justify-between gap-x-4 text-sm font-semibold text-plaster">
            <button type="button" className="min-h-11 underline underline-offset-4" onClick={() => { setStep('form'); setError('') }}>Changer d’adresse</button>
            <button type="button" className="min-h-11 underline underline-offset-4 disabled:text-mute disabled:no-underline" disabled={wait > 0 || busy}
              onClick={async () => { setError(''); setBusy(true); try { await sendCode() } catch { setError('Pas de connexion internet. Réessayez.') } finally { setBusy(false) } }}>
              {wait > 0 ? `Nouveau code dans ${wait} s` : 'Renvoyer un code'}
            </button>
          </div>
        </div>
      </form>
    )
  }

  return (
    <div>
      <h1 className="display text-4xl">{isSignup ? 'Créez votre compte' : byCode ? 'Recevez un code' : 'Bon retour'}</h1>
      <p className="mt-3 text-mute">
        {isSignup ? 'Gratuit, en une minute. Votre adresse e-mail est confirmée par un code.'
          : byCode ? 'Un code à 6 chiffres vous connecte, puis vous choisissez un nouveau mot de passe.'
          : 'Connectez-vous pour retrouver vos demandes et vos missions.'}
      </p>

      {isSignup && (
        <fieldset className="mt-6">
          <legend className="label">Vous venez pour</legend>
          <div className="grid grid-cols-2 gap-2">
            {(['client', 'worker'] as const).map((r) => (
              <button key={r} type="button" aria-pressed={role === r} onClick={() => setRole(r)}
                className={`rounded-[18px] border-2 p-4 text-left transition-colors ${role === r ? 'border-hiviz bg-hiviz text-night' : 'border-line bg-surface text-ink hover:border-mute'}`}>
                <span className="block font-bold">{r === 'client' ? 'Faire réparer' : 'Réparer'}</span>
                <span className={`mt-0.5 block text-sm ${role === r ? '' : 'text-mute'}`}>{r === 'client' ? 'Je suis un particulier' : 'Je suis intervenant'}</span>
              </button>
            ))}
          </div>
        </fieldset>
      )}

      <button type="button" onClick={withGoogle} disabled={busy} className="btn mt-6 bg-ink text-night hover:bg-white">
        <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
          <path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.9-6.9C35.9 2.4 30.5 0 24 0 14.6 0 6.5 5.4 2.6 13.2l8 6.2C12.5 13.7 17.8 9.5 24 9.5z" />
          <path fill="#4285F4" d="M47 24.6c0-1.6-.2-3.1-.4-4.6H24v9h12.9c-.6 3-2.3 5.5-4.8 7.2l7.7 6C44.4 38 47 31.8 47 24.6z" />
          <path fill="#FBBC05" d="M10.5 28.6A14.5 14.5 0 0 1 9.8 24c0-1.6.3-3.1.8-4.6l-8-6.2A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.8l7.9-6.2z" />
          <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.2 1.5-4.9 2.3-8.2 2.3-6.3 0-11.6-4.2-13.5-9.9l-7.9 6.2C6.5 42.6 14.6 48 24 48z" />
        </svg>
        Continuer avec Google
      </button>
      <p className="my-5 flex items-center gap-3 text-sm text-mute before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">ou avec votre e-mail</p>

      <form onSubmit={submit} className="sheet !pt-1" noValidate>
        {isSignup && (
          <div className="mt-4">
            <label htmlFor="name" className="label">Votre prénom</label>
            <input id="name" className="field" autoComplete="given-name" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
        )}
        <div className="mt-4">
          <label htmlFor="email" className="label">Votre e-mail</label>
          <input id="email" type="email" inputMode="email" className="field" autoComplete="email" maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        {(isSignup || !byCode) && (
          <PasswordField id="password" label="Mot de passe" autoComplete={isSignup ? 'new-password' : 'current-password'}
            value={password} onChange={setPassword} help={isSignup ? PASSWORD_HELP : undefined} />
        )}
        {isSignup && (
          <label className="mt-5 flex items-start gap-3 text-sm">
            <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-hiviz" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />
            <span>J’ai 18 ans ou plus et j’accepte les <Link href="/terms" target="_blank" className="font-semibold underline underline-offset-4">conditions générales</Link> et la <Link href="/privacy" target="_blank" className="font-semibold underline underline-offset-4">politique de confidentialité</Link>.</span>
          </label>
        )}
        {alert}
        <button className="btn-primary mt-5" disabled={busy}>
          {busy ? 'Un instant…' : isSignup ? 'Créer mon compte' : byCode ? 'Recevoir un code' : 'Me connecter'}
        </button>
        {!isSignup && (
          <button type="button" className="mt-2 min-h-11 w-full text-sm font-semibold text-plaster underline underline-offset-4" onClick={() => { setByCode(!byCode); setError('') }}>
            {byCode ? 'Utiliser mon mot de passe' : 'Mot de passe oublié ?'}
          </button>
        )}
      </form>

      <p className="mt-6 text-center">
        {isSignup ? 'Déjà un compte ? ' : 'Pas encore de compte ? '}
        <Link href={switchHref} className="font-bold text-hiviz underline underline-offset-4">{isSignup ? 'Se connecter' : 'Créer un compte'}</Link>
      </p>
      {isSignup && <p className="mt-3 text-center text-xs text-mute">Avec Google, vous acceptez aussi ces conditions et confirmez avoir 18 ans ou plus.</p>}
    </div>
  )
}
