import Header from './Header'
import BottomNav from './BottomNav'
import LegalFooter from './LegalFooter'
import PrelaunchBanner from './PrelaunchBanner'
import { getOptionalViewer } from '@/lib/supabase/server'

/** `text` : pages à lire, sur une largeur confortable. Sinon toute la largeur du site, comme l'en-tête. */
export default async function Page({ children, text }: { children: React.ReactNode; text?: boolean }) {
  const { userId, role } = await getOptionalViewer()
  return (
    <div className="flex min-h-dvh flex-col">
      <PrelaunchBanner />
      <Header />
      <main className="mx-auto w-full max-w-[1200px] flex-1 px-5 pb-12 pt-7 md:pt-10 lg:px-10 lg:pb-20 lg:pt-14">
        {text ? <div className="mx-auto max-w-3xl">{children}</div> : children}
      </main>
      <LegalFooter className={`mx-auto w-full max-w-[1200px] border-t border-line px-5 pt-5 lg:px-10 ${userId ? 'pb-[calc(env(safe-area-inset-bottom)+104px)] md:pb-8' : 'pb-[calc(env(safe-area-inset-bottom)+24px)]'}`} />
      {userId && role && <BottomNav role={role} />}
    </div>
  )
}
