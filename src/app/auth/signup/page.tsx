import { redirect } from 'next/navigation'
import AuthLayout from '@/components/auth/AuthLayout'
import AuthForm from '@/components/auth/AuthForm'
import { safePath } from '@/lib/http'
import { getOptionalViewer } from '@/lib/supabase/server'

export const metadata = { title: 'Créer un compte' }

export default async function Signup({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams
  if ((await getOptionalViewer()).userId) redirect(safePath(sp.next, '/espace'))
  return (
    <AuthLayout>
      <AuthForm mode="signup" next={sp.next} initialRole={sp.role === 'worker' ? 'worker' : 'client'} />
    </AuthLayout>
  )
}
