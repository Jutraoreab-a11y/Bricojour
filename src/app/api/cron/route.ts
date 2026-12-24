import { createAdminClient } from '@/lib/supabase/admin'
import { dispatchMission } from '@/lib/matching'
import { captureExpiring, finalizeQuote, releasePayment, settleMission } from '@/lib/payments'
import { sendPush } from '@/lib/push'
import { PROTECTION_HOURS, SEARCH_TIMEOUT_HOURS } from '@/lib/config'
import { formatEuros } from '@/lib/money'
import { json, logError } from '@/lib/http'

/**
 * Toutes les 5 minutes (vercel.json, exécuté par l’hébergeur) :
 *  1. relance la diffusion des missions en recherche (nouveaux intervenants disponibles) ;
 *  2. annule les recherches trop longues ;
 *  3. clôt les missions laissées en plan ;
 *  4. débite le client et verse l'intervenant après 48 h sans signalement (rappel au client à mi-délai) ;
 *  5. rattrape les paiements, remboursements et versements inachevés.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET
  // Sans secret configuré, la tâche est fermée (sinon « Bearer undefined » l'ouvrirait à tous).
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) {
    return json({ error: 'non autorisé' }, 401)
  }
  const admin = createAdminClient()
  const hoursAgo = (h: number) => new Date(Date.now() - h * 3600_000).toISOString()
  const cutoff = hoursAgo(SEARCH_TIMEOUT_HOURS)

  // Devis acceptés dont l'avis de Stripe s'est perdu
  const { data: openQuotes } = await admin.from('mission_quotes').select('id').eq('status', 'sent').not('stripe_payment_intent_id', 'is', null)
  for (const q of openQuotes ?? []) await finalizeQuote(q.id).catch((e) => logError(`devis ${q.id}`, e))
  await captureExpiring()

  // Anciennes demandes restées à l'étape de la carte
  const { data: unpaid } = await admin.from('missions')
    .update({ status: 'cancelled', cancelled_at: new Date().toISOString() })
    .eq('status', 'pending_payment').lt('created_at', hoursAgo(24)).select('stripe_payment_intent_id')
  for (const m of unpaid ?? []) await releasePayment(m.stripe_payment_intent_id)

  const { data: expired } = await admin.from('missions')
    .update({ status: 'cancelled', cancelled_at: new Date().toISOString() })
    .eq('status', 'searching').is('blocked_at', null).lt('searching_since', cutoff)
    .select('id, client_id')
  for (const m of expired ?? []) {
    await admin.from('proposals').update({ status: 'expired' }).eq('mission_id', m.id).eq('status', 'notified')
    await sendPush([m.client_id], { title: 'Aucun intervenant disponible', body: 'Votre demande est annulée, sans aucun frais.', url: `/missions/${m.id}` })
  }

  const { data: searching } = await admin.from('missions').select('id').eq('status', 'searching')
  let notified = 0
  for (const m of searching ?? []) notified += await dispatchMission(m.id)

  // Intervenant jamais venu ou devis jamais accepté : annulée. Acceptée mais laissée en plan : le client a 48 h pour répondre.
  const { data: staleRows, error: staleError } = await admin.rpc('close_stale_missions')
  if (staleError) logError('missions en plan', staleError)
  const stale = (staleRows ?? []) as { mission_id: string; client_id: string; worker_id: string; payment_intent: string | null; was_paid: boolean }[]
  for (const m of stale) {
    if (m.was_paid) {
      await sendPush([m.client_id], { title: 'C’est terminé ?', body: `Confirmez ou signalez un problème. Sans réponse, l’intervenant est payé dans ${PROTECTION_HOURS} h.`, url: `/missions/${m.mission_id}` })
      continue
    }
    await releasePayment(m.payment_intent)
    await sendPush([m.client_id], { title: 'Demande annulée', body: 'L’intervention n’a pas eu lieu. Rien n’a été débité.', url: `/missions/${m.mission_id}` })
    await sendPush([m.worker_id], { title: 'Mission annulée', body: 'La mission n’a pas été menée à temps.', url: `/pro/missions/${m.mission_id}` })
  }

  // Versement automatique : 48 h sans signalement après la fin
  const { data: released, error: releaseError } = await admin.rpc('release_due_transactions')
  if (releaseError) logError('versements automatiques', releaseError)
  const autoReleased = ((released ?? []) as (string | { release_due_transactions: string })[])
    .map((r) => (typeof r === 'string' ? r : r.release_due_transactions))

  // Rappel unique à mi-délai
  const { data: waiting } = await admin.from('transactions')
    .select('id, mission_id, client_id, gross_amount, missions!inner(status, finished_at)')
    .eq('missions.status', 'awaiting_validation').in('status', ['pending_capture', 'captured'])
    .is('released_at', null).is('reminded_at', null).lt('missions.finished_at', hoursAgo(PROTECTION_HOURS / 2))
  for (const w of waiting ?? []) {
    await admin.from('transactions').update({ reminded_at: new Date().toISOString() }).eq('id', w.id)
    await sendPush([w.client_id], { title: 'Tout est OK ?', body: `Sans signalement de votre part, ${formatEuros(w.gross_amount)} seront débités dans les 24 h.`, url: `/missions/${w.mission_id}` })
  }

  // Paiements inachevés : à encaisser, ou accord donné mais argent pas encore parti
  const { data: unsettled } = await admin.from('transactions').select('mission_id')
    .in('status', ['pending_capture', 'captured', 'failed']).not('released_at', 'is', null)
  let settled = 0
  for (const t of unsettled ?? []) {
    try { await settleMission(t.mission_id); settled++ } catch (e) { logError(`paiement ${t.mission_id}`, e) }
  }

  for (const id of autoReleased) {
    const { data: m } = await admin.from('transactions').select('provider_id, payout_amount, is_test').eq('mission_id', id).single()
    if (m) await sendPush([m.provider_id], { title: 'Paiement libéré', body: m.is_test ? 'Mission test terminée.' : `${formatEuros(m.payout_amount)} en route vers votre compte.`, url: `/pro/missions/${id}` })
  }

  // Conservation annoncée : messages supprimés 12 mois après la fermeture de la discussion
  const purgeBefore = new Date(Date.now() - 365 * 24 * 3600_000).toISOString()
  const { data: oldChats } = await admin.from('chats').select('id').lt('closes_at', purgeBefore)
  if (oldChats?.length) {
    await admin.from('chat_messages').delete().in('chat_id', oldChats.map((c) => c.id))
  }

  // Sessions de plus de 30 jours : reconnexion obligatoire
  await admin.rpc('purge_old_sessions')

  return json({ expired: expired?.length ?? 0, notified, stale: stale.length, autoReleased: autoReleased.length, settled, purgedChats: oldChats?.length ?? 0 })
}
