import 'server-only'
import { createClient } from './supabase/server'
import { createAdminClient } from './supabase/admin'
import { logError } from './http'

/** Compte administrateur connecté, ou null. À appeler en premier dans chaque route d'administration. */
export async function currentAdmin() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const { data } = await supabase.rpc('is_admin')
  return data === true ? user.id : null
}

export async function emailOf(userId: string | null) {
  if (!userId) return null
  const { data } = await createAdminClient().auth.admin.getUserById(userId)
  return data.user?.email ?? null
}

/** Journal des décisions : qui, quoi, pourquoi, et si la personne a été prévenue. */
export async function logAction(row: { admin_id: string; action: string; user_id?: string | null; mission_id?: string | null; reason?: string | null; email_sent?: boolean | null }) {
  const { error } = await createAdminClient().from('admin_actions').insert(row)
  if (error) logError('journal', error)
}
