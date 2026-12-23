import Link from 'next/link'
import { getOptionalViewer } from '@/lib/supabase/server'
import { APP_NAME } from '@/lib/config'
import Logo from '@/components/Logo'
import TopNav from './TopNav'

export default async function Header() {
  const { userId, role, name } = await getOptionalViewer()

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-concrete/90 pt-[env(safe-area-inset-top)] backdrop-blur">
      <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-3 px-5 lg:px-10">
        <Link href={userId ? '/espace' : '/'} aria-label={userId ? `${APP_NAME}, mon espace` : `${APP_NAME}, accueil`}><Logo size={30} textClassName="text-lg sm:text-xl" /></Link>
        {userId && role ? (
          <>
            <TopNav role={role} />
            <Link href="/compte" aria-label="Mon compte" className="display grid h-11 w-11 place-items-center rounded-full bg-hiviz text-lg text-night md:hidden">
              {(name?.trim()[0] ?? 'F').toUpperCase()}
            </Link>
          </>
        ) : (
          <nav className="flex items-center gap-1 text-sm font-semibold sm:gap-2" aria-label="Compte">
            <Link href="/auth/login" className="inline-flex min-h-11 items-center rounded-full px-3 hover:bg-surface">Connexion</Link>
            <Link href="/auth/signup" className="inline-flex min-h-11 items-center whitespace-nowrap rounded-full bg-hiviz px-4 font-bold text-night hover:bg-[#FFD633]">
              <span className="sm:hidden">S’inscrire</span><span className="hidden sm:inline">Créer un compte</span>
            </Link>
          </nav>
        )}
      </div>
    </header>
  )
}
