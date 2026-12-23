import Header from './Header'
import BottomNav from './BottomNav'
import LegalFooter from './LegalFooter'
import PrelaunchBanner from './PrelaunchBanner'
import { getOptionalViewer } from '@/lib/supabase/server'

export default async function Page({ children, narrow }: { children: React.ReactNode; narrow?: boolean }) {
  const { userId, role } = await getOptionalViewer()
  const width = narrow ? 'max-w-md' : 'max-w-md md:max-w-2xl'
  return (
    <>
      <PrelaunchBanner />
      <Header />
      <main className={`mx-auto px-5 pb-12 pt-7 md:pt-10 ${width}`}>{children}</main>
      <LegalFooter className={`mx-auto border-t border-line px-5 pt-5 ${width} ${userId ? 'pb-[calc(env(safe-area-inset-bottom)+104px)] md:pb-8' : 'pb-[calc(env(safe-area-inset-bottom)+24px)]'}`} />
      {userId && role && <BottomNav role={role} />}
    </>
  )
}
