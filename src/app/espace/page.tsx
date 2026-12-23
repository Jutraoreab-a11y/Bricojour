import { redirect } from 'next/navigation'
import { getOptionalViewer } from '@/lib/supabase/server'

/** Point d'entrée après connexion : chacun arrive dans son espace. */
export default async function Espace() {
  const { role } = await getOptionalViewer()
  redirect(role === 'admin' ? '/admin' : role === 'worker' ? '/handyman/dashboard' : '/client/dashboard')
}
