'use client'

import { useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'

type Mode = 'login' | 'signup'
type Role = 'client' | 'worker'

const supabaseReady = () => !!process.env.NEXT_PUBLIC_SUPABASE_URL && !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

/** Connexion et inscription avec Google : l'adresse e-mail est déjà vérifiée, aucun message à envoyer. */
export default function AuthForm({ mode, next, initialRole, linkError }: {
  mode: Mode
  next?: string
  initialRole: Role
  linkError?: boolean
}) {
  const [role, setRole] = useState<Role>(initialRole)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(linkError ? 'La connexion n’a pas abouti. Réessayez.' : '')

  const isSignup = mode === 'signup'

  async function withGoogle() {
    setError('')
    if (!supabaseReady()) { setError('La connexion n’est pas encore configurée sur cet environnement.'); return }
    setBusy(true)
    const fallback = role === 'worker' ? '/handyman/dashboard' : '/client/dashboard'
    const target = next && /^\/(?![/\\])/.test(next) ? next : fallback
    const back = new URLSearchParams({ next: target })
    if (isSignup && role === 'worker') back.set('role', 'worker')
    const { error: err } = await createClient().auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/auth/callback?${back}` },
    })
    if (err) { setBusy(false); setError('Connexion impossible pour le moment. Réessayez.') }
  }

  const switchHref = `${isSignup ? '/auth/login' : '/auth/signup'}${next ? `?next=${encodeURIComponent(next)}` : ''}`

  return (
    <div className="mt-2">
      <h1 className="display text-4xl">{isSignup ? 'Créer un compte' : 'Connexion'}</h1>
      <p className="mt-2 text-mute">Sans mot de passe : votre compte Google suffit.</p>

      {isSignup && (
        <fieldset className="mt-6 grid grid-cols-2 gap-2 rounded-[14px] bg-white p-1">
          <legend className="sr-only">Je suis</legend>
          {(['client', 'worker'] as const).map((r) => (
            <button key={r} type="button" aria-pressed={role === r} onClick={() => setRole(r)}
              className={`rounded-[10px] py-3 text-sm font-bold ${role === r ? 'bg-ink text-white' : 'text-mute'}`}>
              {r === 'client' ? 'Je suis un particulier' : 'Je suis intervenant'}
            </button>
          ))}
        </fieldset>
      )}

      {error && <p className="error" role="alert">{error}</p>}
      <button type="button" onClick={withGoogle} disabled={busy}
        className="mt-6 flex w-full items-center justify-center gap-3 rounded-[14px] bg-white px-4 py-4 font-bold text-ink disabled:opacity-60">
        <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
          <path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.9-6.9C35.9 2.4 30.5 0 24 0 14.6 0 6.5 5.4 2.6 13.2l8 6.2C12.5 13.7 17.8 9.5 24 9.5z" />
          <path fill="#4285F4" d="M47 24.6c0-1.6-.2-3.1-.4-4.6H24v9h12.9c-.6 3-2.3 5.5-4.8 7.2l7.7 6C44.4 38 47 31.8 47 24.6z" />
          <path fill="#FBBC05" d="M10.5 28.6A14.5 14.5 0 0 1 9.8 24c0-1.6.3-3.1.8-4.6l-8-6.2A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.8l7.9-6.2z" />
          <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.2 1.5-4.9 2.3-8.2 2.3-6.3 0-11.6-4.2-13.5-9.9l-7.9 6.2C6.5 42.6 14.6 48 24 48z" />
        </svg>
        {busy ? 'Ouverture de Google…' : 'Continuer avec Google'}
      </button>

      <p className="mt-4 text-center text-sm">
        {isSignup ? 'Déjà un compte ? ' : 'Pas encore de compte ? '}
        <Link href={switchHref} className="font-semibold text-plaster underline underline-offset-4">
          {isSignup ? 'Se connecter' : 'Créer un compte'}
        </Link>
      </p>
      <p className="mt-3 text-center text-xs text-mute">
        En continuant, vous acceptez les <Link href="/terms" className="underline">conditions générales</Link> et la <Link href="/privacy" className="underline">politique de confidentialité</Link>.
      </p>
    </div>
  )
}
