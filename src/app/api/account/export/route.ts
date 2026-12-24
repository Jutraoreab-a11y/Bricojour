import { getSessionUser } from '@/lib/supabase/server'
import { json, logError, rateLimited, tooMany } from '@/lib/http'

/** Droit d'accès et de portabilité (RGPD) : les données du compte connecté, lues avec ses propres droits. */
export async function GET() {
  const { supabase, user } = await getSessionUser()
  if (!user) return json({ message: 'Reconnectez-vous.' }, 401)
  if (rateLimited(`export:${user.id}`, 5)) return tooMany()

  const id = user.id
  const results = await Promise.all([
    supabase.from('users').select('*').eq('id', id).single(),
    supabase.from('missions').select('*').eq('client_id', id),
    supabase.from('missions').select('id, title, status, scheduled_date, actual_hours, worker_payout_cents, created_at, validated_at').eq('worker_id', id),
    supabase.from('client_transactions').select('*'),
    supabase.from('provider_transactions').select('*'),
    supabase.from('chat_messages').select('*').eq('sender_id', id),
    supabase.from('reviews').select('*').eq('reviewer_id', id),
    supabase.from('loyalty_ledger').select('*').eq('client_id', id),
    supabase.from('worker_categories').select('*').eq('worker_id', id),
    supabase.from('client_quotes').select('*'),
    supabase.from('provider_quotes').select('*'),
  ])
  const failed = results.find((r) => r.error)
  if (failed) { logError('export', failed.error); return json({ message: 'Téléchargement impossible pour le moment. Réessayez.' }, 500) }

  const [compte, demandes, interventions, paiements, versements, messages, avis, fidelite, competences, devis_recus, devis_envoyes] = results.map((r) => r.data)
  const body = { genere_le: new Date().toISOString(), email: user.email, compte, demandes, interventions, paiements, versements, messages, avis, fidelite, competences, devis_recus, devis_envoyes }
  return new Response(JSON.stringify(body, null, 2), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': 'attachment; filename="mes-donnees-fabrico.json"',
      'Cache-Control': 'no-store',
    },
  })
}
