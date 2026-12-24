import { getSessionUser } from '@/lib/supabase/server'
import { proveIdentity } from '@/lib/identity'
import { json, logError, publicOrigin, rateLimited, tooMany } from '@/lib/http'

/** Change l'adresse de connexion. Rien ne change tant que le lien reçu à la nouvelle adresse n'est pas ouvert. */
export async function POST(request: Request) {
  const { supabase, user } = await getSessionUser()
  if (!user) return json({ message: 'Reconnectez-vous.' }, 401)
  if (rateLimited(`email:${user.id}`, 5, 15 * 60_000)) return tooMany()
  const b = (await request.json().catch(() => null)) as { email?: unknown; current?: unknown } | null
  const email = typeof b?.email === 'string' ? b.email.trim().toLowerCase() : ''
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return json({ message: 'Adresse e-mail invalide.' }, 400)
  if (email === user.email?.toLowerCase()) return json({ message: 'C’est déjà votre adresse.' }, 400)
  const refusal = await proveIdentity(supabase, user, b?.current)
  if (refusal) return json({ message: refusal }, 400)
  const { error } = await supabase.auth.updateUser({ email }, { emailRedirectTo: `${publicOrigin(request)}/espace` })
  if (error) {
    logError('changement d’e-mail', error)
    return json({ message: error.code === 'email_exists' ? 'Cette adresse a déjà un compte.' : 'E-mail de confirmation non envoyé. Réessayez dans une minute.' }, 400)
  }
  return json({ ok: true })
}
