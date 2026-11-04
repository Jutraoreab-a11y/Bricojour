import 'server-only'
import { createClient, supabaseConfigured } from './supabase/server'

/** Solde de points du client connecté ; null si visiteur ou base indisponible. */
export async function getLoyaltyBalance(): Promise<number | null> {
  if (!supabaseConfigured()) return null
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return null
    const { data, error } = await supabase.rpc('loyalty_balance')
    if (error) return null
    return Number(data ?? 0)
  } catch {
    return null
  }
}
