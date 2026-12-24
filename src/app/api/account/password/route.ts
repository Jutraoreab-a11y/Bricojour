import { getSessionUser } from '@/lib/supabase/server'
import { json, logError, rateLimited, tooMany } from '@/lib/http'
import { proveIdentity } from '@/lib/identity'
import { PASSWORD_HELP, PASSWORD_RULE } from '@/lib/account'

/**
 * Crée ou change le mot de passe. L'ancien est vérifié ici, sauf si la personne vient
 * de prouver son identité par un code reçu par e-mail ou par Google.
 */
export async function POST(request: Request) {
  const { supabase, user } = await getSessionUser()
  if (!user?.email) return json({ message: 'Reconnectez-vous.' }, 401)
  if (rateLimited(`password:${user.id}`, 8, 15 * 60_000)) return tooMany()

  const body = await request.json().catch(() => null) as { current?: unknown; next?: unknown } | null
  const next = body?.next
  const current = body?.current
  if (typeof next !== 'string' || !PASSWORD_RULE.test(next)) return json({ message: PASSWORD_HELP }, 400)

  const refusal = await proveIdentity(supabase, user, current)
  if (refusal) return json({ message: refusal }, 400)

  const { error } = await supabase.auth.updateUser({ password: next })
  if (error) { logError('mot de passe', error); return json({ message: 'Enregistrement impossible. Reconnectez-vous puis réessayez.' }, 400) }
  // Un mot de passe changé ferme les sessions ouvertes ailleurs.
  await supabase.auth.signOut({ scope: 'others' })
  return json({ ok: true })
}
