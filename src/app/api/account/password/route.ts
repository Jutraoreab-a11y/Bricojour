import { createClient as createPlainClient } from '@supabase/supabase-js'
import { getSessionUser } from '@/lib/supabase/server'
import { json, logError, rateLimited, tooMany } from '@/lib/http'
import { PASSWORD_HELP, PASSWORD_RULE } from '@/lib/account'

const FRESH_MS = 15 * 60_000

/**
 * Crée ou change le mot de passe. L'ancien est vérifié ici, sauf si la personne vient
 * de prouver son identité par un code reçu par e-mail ou par Google.
 */
export async function POST(request: Request) {
  const { supabase, user } = await getSessionUser()
  if (!user?.email) return json({ message: 'Reconnectez-vous.' }, 401)
  if (rateLimited(`password:${user.id}`, 8, FRESH_MS)) return tooMany()

  const body = await request.json().catch(() => null) as { current?: unknown; next?: unknown } | null
  const next = body?.next
  const current = body?.current
  if (typeof next !== 'string' || !PASSWORD_RULE.test(next)) return json({ message: PASSWORD_HELP }, 400)

  const token = (await supabase.auth.getSession()).data.session?.access_token ?? ''
  let method = ''
  try {
    method = JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString()).amr?.[0]?.method ?? ''
  } catch { /* jeton illisible : l'ancien mot de passe sera demandé */ }
  const recent = !!user.last_sign_in_at && Date.now() - new Date(user.last_sign_in_at).getTime() < FRESH_MS
  const proven = recent && ['otp', 'oauth', 'recovery'].includes(method)

  if (!proven) {
    if (typeof current !== 'string' || !current) return json({ message: 'Entrez votre mot de passe actuel.' }, 400)
    // Client jetable : vérifie sans toucher à la session du navigateur.
    const probe = createPlainClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
    const { error } = await probe.auth.signInWithPassword({ email: user.email, password: current })
    if (error) return json({ message: 'Mot de passe actuel incorrect.' }, 400)
    await probe.auth.signOut({ scope: 'local' })
  }

  const { error } = await supabase.auth.updateUser({ password: next })
  if (error) { logError('mot de passe', error); return json({ message: 'Enregistrement impossible. Reconnectez-vous puis réessayez.' }, 400) }
  // Un mot de passe changé ferme les sessions ouvertes ailleurs.
  await supabase.auth.signOut({ scope: 'others' })
  return json({ ok: true })
}
