import { redirect } from 'next/navigation'
import Page from '@/components/Page'
import AuthForm from '@/components/auth/AuthForm'
import { safePath } from '@/lib/http'
import { getOptionalViewer } from '@/lib/supabase/server'

export const metadata = { title: 'Connexion' }

export default async function Login({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams
  // Un compte connecté peut redemander un code (mot de passe oublié) ; sinon il va dans son espace.
  if (sp.code !== '1' && (await getOptionalViewer()).userId) redirect(safePath(sp.next, '/espace'))
  return (
    <Page narrow>
      <AuthForm mode="login" next={sp.next} initialRole={sp.role === 'worker' ? 'worker' : 'client'} linkError={sp.erreur === 'lien'} startWithCode={sp.code === '1'} />
    </Page>
  )
}
