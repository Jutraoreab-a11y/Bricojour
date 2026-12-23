import { getSessionUser } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { json, logError, rateLimited, tooMany } from '@/lib/http'

const KEPT = 'Votre compte est lié à des interventions ou à des versements, dont la loi impose de garder les pièces. Écrivez-nous (adresse dans la page Confidentialité) pour l’effacement du reste.'

/** Suppression immédiate d'un compte sans historique ; sinon la loi impose de garder les pièces comptables. */
export async function POST() {
  const { supabase, user } = await getSessionUser()
  if (!user) return json({ message: 'Reconnectez-vous.' }, 401)
  if (rateLimited(`delete:${user.id}`, 5)) return tooMany()
  const admin = createAdminClient()
  const [{ data: me, error: e1 }, { count, error: e2 }] = await Promise.all([
    admin.from('users').select('role, stripe_account_id').eq('id', user.id).single(),
    admin.from('missions').select('id', { count: 'exact', head: true }).or(`client_id.eq.${user.id},worker_id.eq.${user.id}`),
  ])
  if (e1 || e2) { logError('suppression', e1 ?? e2); return json({ message: 'Suppression impossible pour le moment. Réessayez.' }, 500) }
  if (me?.role === 'admin') return json({ message: 'Un compte administrateur ne se supprime pas ici.' }, 403)
  if (count || me?.stripe_account_id) return json({ message: KEPT }, 409)

  for (const bucket of ['portfolio', 'mission-photos'] as const) {
    const { data } = await admin.storage.from(bucket).list(user.id, { limit: 1000 })
    if (data?.length) await admin.storage.from(bucket).remove(data.map((f) => `${user.id}/${f.name}`))
  }
  const { error } = await admin.auth.admin.deleteUser(user.id)
  if (error) { logError('suppression', error); return json({ message: KEPT }, 409) }
  await supabase.auth.signOut({ scope: 'local' }).catch(() => {})
  return json({ ok: true })
}
