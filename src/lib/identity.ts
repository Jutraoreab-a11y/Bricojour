import 'server-only'
import { createClient as createPlainClient, type SupabaseClient, type User } from '@supabase/supabase-js'

const FRESH_MS = 15 * 60_000

/**
 * Avant un changement d'accès : mot de passe actuel, sauf si la personne vient de prouver son
 * identité par un code reçu par e-mail ou par Google. Renvoie le message de refus, ou null.
 */
export async function proveIdentity(supabase: SupabaseClient, user: User, current: unknown): Promise<string | null> {
  const token = (await supabase.auth.getSession()).data.session?.access_token ?? ''
  let method = ''
  try {
    method = JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString()).amr?.[0]?.method ?? ''
  } catch { /* jeton illisible : le mot de passe sera demandé */ }
  const recent = !!user.last_sign_in_at && Date.now() - new Date(user.last_sign_in_at).getTime() < FRESH_MS
  if (recent && ['otp', 'oauth', 'recovery'].includes(method)) return null

  if (typeof current !== 'string' || !current) return 'Entrez votre mot de passe actuel.'
  // Client jetable : vérifie sans toucher à la session du navigateur.
  const probe = createPlainClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { error } = await probe.auth.signInWithPassword({ email: user.email!, password: current })
  if (error) return 'Mot de passe actuel incorrect.'
  await probe.auth.signOut({ scope: 'local' })
  return null
}
