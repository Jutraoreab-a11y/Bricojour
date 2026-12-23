import { createAdminClient } from '@/lib/supabase/admin'
import { dispatchMission } from '@/lib/matching'
import { releasePayment, settleMission } from '@/lib/payments'
import { sendPush } from '@/lib/push'
import { NO_COMPLETION_HOURS, NO_SHOW_HOURS, PROTECTION_HOURS, SEARCH_TIMEOUT_HOURS } from '@/lib/config'
import { formatEuros } from '@/lib/money'
import { json, logError } from '@/lib/http'

/**
 * Toutes les 5 minutes (vercel.json, exécuté par l’hébergeur) :
 *  1. relance la diffusion des missions en recherche (nouveaux intervenants disponibles) ;
 *  2. annule les recherches trop longues et libère la carte ;
 *  3. annule les missions abandonnées par l'intervenant et libère la carte ;
 *  4. verse l'intervenant après 48 h sans signalement (rappel au client à mi-délai) ;
 *  5. rejoue les encaissements, remboursements et versements inachevés.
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

  const { data: expired } = await admin.from('missions')
    .update({ status: 'cancelled', cancelled_at: new Date().toISOString() })
    .eq('status', 'searching').lt('created_at', cutoff)
    .select('id, client_id, stripe_payment_intent_id')
  for (const m of expired ?? []) {
    await releasePayment(m.stripe_payment_intent_id)
    await admin.from('proposals').update({ status: 'expired' }).eq('mission_id', m.id).eq('status', 'notified')
    await sendPush([m.client_id], { title: 'Aucun intervenant disponible', body: 'Votre demande est annulée et votre carte libérée.', url: `/missions/${m.id}` })
  }

  const { data: searching } = await admin.from('missions').select('id').eq('status', 'searching')
  let notified = 0
  for (const m of searching ?? []) notified += await dispatchMission(m.id)

  // Intervenant jamais venu, ou intervention jamais clôturée : le client récupère son argent
  const abandoned = (await Promise.all([
    admin.from('missions').update({ status: 'cancelled', cancelled_at: new Date().toISOString() })
      .eq('status', 'matched').lt('matched_at', hoursAgo(NO_SHOW_HOURS))
      .select('id, client_id, worker_id, stripe_payment_intent_id'),
    admin.from('missions').update({ status: 'cancelled', cancelled_at: new Date().toISOString() })
      .eq('status', 'in_progress').lt('started_at', hoursAgo(NO_COMPLETION_HOURS))
      .select('id, client_id, worker_id, stripe_payment_intent_id'),
  ])).flatMap((r) => r.data ?? [])
  for (const m of abandoned) {
    await releasePayment(m.stripe_payment_intent_id)
    await sendPush([m.client_id], { title: 'Demande annulée', body: 'L’intervention n’a pas été menée à son terme. Votre carte est libérée, rien n’a été débité.', url: `/missions/${m.id}` })
    await sendPush([m.worker_id], { title: 'Mission annulée', body: 'La mission n’a pas été démarrée ou clôturée à temps.', url: `/pro/missions/${m.id}` })
  }

  // Versement automatique : 48 h sans signalement après l'encaissement
  const { data: released, error: releaseError } = await admin.rpc('release_due_transactions')
  if (releaseError) logError('versements automatiques', releaseError)
  const autoReleased = ((released ?? []) as (string | { release_due_transactions: string })[])
    .map((r) => (typeof r === 'string' ? r : r.release_due_transactions))

  // Rappel unique à mi-délai
  const { data: waiting } = await admin.from('transactions')
    .select('id, mission_id, client_id, gross_amount, missions!inner(status)')
    .eq('missions.status', 'awaiting_validation').eq('status', 'captured')
    .is('released_at', null).is('reminded_at', null).lt('captured_at', hoursAgo(PROTECTION_HOURS / 2))
  for (const w of waiting ?? []) {
    await admin.from('transactions').update({ reminded_at: new Date().toISOString() }).eq('id', w.id)
    await sendPush([w.client_id], { title: 'Tout est OK ?', body: `Sans signalement de votre part, ${formatEuros(w.gross_amount)} seront validés dans les 24 h.`, url: `/missions/${w.mission_id}` })
  }

  // Paiements inachevés : à encaisser, ou accord donné mais argent pas encore parti
  const { data: unsettled } = await admin.from('transactions').select('mission_id')
    .in('status', ['pending_capture', 'captured', 'failed'])
    .or('status.neq.captured,released_at.not.is.null').not('stripe_payment_intent_id', 'is', null)
  let settled = 0
  for (const t of unsettled ?? []) {
    try { await settleMission(t.mission_id); settled++ } catch (e) { logError(`paiement ${t.mission_id}`, e) }
  }

  for (const id of autoReleased) {
    const { data: m } = await admin.from('missions').select('worker_id, worker_payout_cents').eq('id', id).single()
    if (m?.worker_id) await sendPush([m.worker_id], { title: 'Paiement libéré', body: `${formatEuros(m.worker_payout_cents)} en route vers votre compte.`, url: `/pro/missions/${id}` })
  }

  // Conservation annoncée : messages supprimés 12 mois après la fermeture de la discussion
  const purgeBefore = new Date(Date.now() - 365 * 24 * 3600_000).toISOString()
  const { data: oldChats } = await admin.from('chats').select('id').lt('closes_at', purgeBefore)
  if (oldChats?.length) {
    await admin.from('chat_messages').delete().in('chat_id', oldChats.map((c) => c.id))
  }

  // Sessions de plus de 30 jours : reconnexion obligatoire
  await admin.rpc('purge_old_sessions')

  return json({ expired: expired?.length ?? 0, notified, abandoned: abandoned.length, autoReleased: autoReleased.length, settled, purgedChats: oldChats?.length ?? 0 })
}
