'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'

/** L'accueil est une page statique : le bouton « Mon espace » se décide dans le navigateur. */
export default function LandingAccount() {
  const [signedIn, setSignedIn] = useState(false)
  useEffect(() => { setSignedIn(/(?:^|; )sb-[^=]*auth-token/.test(document.cookie)) }, [])
  const main = 'inline-flex min-h-11 items-center whitespace-nowrap rounded-full bg-hiviz px-4 font-bold text-night hover:bg-[#FFD633] sm:px-5'
  if (signedIn) return <Link href="/espace" className={main}>Mon espace</Link>
  return (
    <>
      <Link href="/auth/login" className="inline-flex min-h-11 items-center rounded-full px-3 hover:bg-surface">Connexion</Link>
      <Link href="/auth/signup" className={main}><span className="sm:hidden">S’inscrire</span><span className="hidden sm:inline">Créer un compte</span></Link>
    </>
  )
}
