import { redirect } from 'next/navigation'
import AuthLayout from '@/components/auth/AuthLayout'
import AuthForm from '@/components/auth/AuthForm'
import { safePath } from '@/lib/http'
import { getOptionalViewer } from '@/lib/supabase/server'

export const metadata = { title: 'Connexion' }

export default async function Login({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams
  // Un compte connecté peut demander un nouveau mot de passe ; sinon il va dans son espace.
  if (sp.code !== '1' && (await getOptionalViewer()).userId) redirect(safePath(sp.next, '/espace'))
  return (
    <AuthLayout>
      <AuthForm mode="login" next={sp.next} initialRole={sp.role === 'worker' ? 'worker' : 'client'} linkError={sp.erreur === 'lien'} startWithCode={sp.code === '1'} />
    </AuthLayout>
  )
}
