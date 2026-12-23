import { redirect } from 'next/navigation'
import Page from '@/components/Page'
import { getSessionUser } from '@/lib/supabase/server'
import AccountSettings from './AccountSettings'

export const metadata = { title: 'Mon compte' }

export default async function Compte({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams
  const { supabase, user } = await getSessionUser()
  if (!user) redirect('/auth/login?next=/compte')
  const { data: me } = await supabase.from('users').select('full_name, role').eq('id', user.id).single()
  return (
    <Page>
      <AccountSettings userId={user.id} email={user.email ?? ''} name={me?.full_name ?? ''} role={me?.role ?? 'client'} newPassword={sp.mdp === '1'} />
    </Page>
  )
}
