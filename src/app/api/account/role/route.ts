import { getSessionUser } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { json, rateLimited, tooMany } from '@/lib/http'

/**
 * Le profil est créé dès la première demande de code. Si la personne revient et choisit
 * « intervenant » avant de confirmer son adresse, on applique son dernier choix,
 * seulement pendant les minutes qui suivent la confirmation.
 */
export async function POST() {
  const { user } = await getSessionUser()
  if (!user) return json({ ok: false }, 401)
  if (rateLimited(`role:${user.id}`, 5)) return tooMany()
  const confirmed = user.email_confirmed_at ? new Date(user.email_confirmed_at).getTime() : 0
  if (user.user_metadata?.role === 'worker' && Date.now() - confirmed < 5 * 60_000) {
    await createAdminClient().from('users').update({ role: 'worker', worker_status: 'onboarding' })
      .eq('id', user.id).eq('role', 'client')
  }
  return json({ ok: true })
}
