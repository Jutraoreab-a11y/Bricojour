'use client'

import { useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'

const AuthForm = dynamic(() => import('./auth/AuthForm'), { loading: () => <p className="py-24 text-center text-mute" role="status">Un instant…</p> })
const OPEN = 'fabrico:connexion'

/** L'accueil est une page statique : la session se lit dans le navigateur. */
function useSignedIn() {
  const [signedIn, setSignedIn] = useState(false)
  useEffect(() => { setSignedIn(/(?:^|; )sb-[^=]*auth-token/.test(document.cookie)) }, [])
  return signedIn
}

const openLogin = () => window.dispatchEvent(new Event(OPEN))

/** En-tête de l'accueil : la connexion s'ouvre sur place, sans changer de page. */
export default function LandingAccount() {
  const signedIn = useSignedIn()
  const dialog = useRef<HTMLDialogElement>(null)
  const [opened, setOpened] = useState(false)
  useEffect(() => {
    const open = () => { setOpened(true); if (!dialog.current?.open) dialog.current?.showModal() }
    window.addEventListener(OPEN, open)
    return () => window.removeEventListener(OPEN, open)
  }, [])

  const main = 'inline-flex min-h-11 items-center whitespace-nowrap rounded-full bg-hiviz px-4 font-bold text-night hover:bg-[#FFD633] sm:px-5'
  if (signedIn) return <Link href="/espace" className={main}>Mon espace</Link>
  return (
    <>
      <button type="button" onClick={openLogin} aria-haspopup="dialog" className="inline-flex min-h-11 items-center rounded-full px-3 hover:bg-surface">Connexion</button>
      <Link href="/auth/signup" className={main}><span className="sm:hidden">S’inscrire</span><span className="hidden sm:inline">Créer un compte</span></Link>
      <dialog ref={dialog} aria-label="Connexion" onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close() }}
        className="m-auto max-h-[92dvh] w-[calc(100%-1.5rem)] max-w-md overflow-y-auto overscroll-contain rounded-[28px] border border-line bg-concrete p-0 text-base font-normal text-ink backdrop:bg-black/70">
        <div className="relative p-5 sm:p-7">
          <button type="button" onClick={() => dialog.current?.close()} aria-label="Fermer"
            className="absolute right-3 top-3 grid h-11 w-11 place-items-center rounded-full text-2xl text-mute hover:bg-surface hover:text-ink">×</button>
          {opened && <AuthForm mode="login" initialRole="client" embedded />}
        </div>
      </dialog>
    </>
  )
}

/** Sous le héros : accès direct pour ceux qui ont déjà un compte. */
export function LandingLogin() {
  const signedIn = useSignedIn()
  const link = 'inline-flex min-h-11 items-center font-bold text-hiviz underline underline-offset-4'
  return (
    <p className="mt-3 flex flex-wrap items-center gap-x-2 text-mute">
      {signedIn ? 'Vous êtes connecté.' : 'Déjà un compte ?'}
      {signedIn
        ? <Link href="/espace" className={link}>Ouvrir mon espace</Link>
        : <button type="button" onClick={openLogin} aria-haspopup="dialog" className={link}>Se connecter</button>}
    </p>
  )
}
