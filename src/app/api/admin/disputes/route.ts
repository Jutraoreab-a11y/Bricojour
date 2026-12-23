import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { settleMission } from '@/lib/payments'
import { sendPush } from '@/lib/push'
import { errorMessage, isUuid, json, logError } from '@/lib/http'

/** Décision du support : 0 % = versement à l'intervenant, 100 % = remboursement total, sinon partage. */
export async function POST(req: Request) {
  const supabase = await createClient()
  const { data: isAdmin } = await supabase.rpc('is_admin')
  if (!isAdmin) return json({ message: 'Accès refusé.' }, 403)

  const { missionId, refundPercent } = (await req.json().catch(() => null)) ?? {}
  if (!isUuid(missionId)) return json({ message: 'Demande invalide.' }, 400)
  if (!Number.isInteger(refundPercent) || refundPercent < 0 || refundPercent > 100) {
    return json({ message: 'Pourcentage invalide (0 à 100).' }, 400)
  }

  const admin = createAdminClient()
  const { error } = await admin.rpc('resolve_dispute', { p_mission_id: missionId, p_refund_percent: refundPercent })
  if (error) return json({ message: errorMessage(error) }, 400)

  let paid = true
  await settleMission(missionId).catch((e) => { paid = false; logError(`paiement ${missionId}`, e) })

  const { data: m } = await admin.from('missions').select('client_id, worker_id').eq('id', missionId).single()
  if (m) {
    const refunded = refundPercent > 0
    await sendPush([m.client_id], { title: 'Signalement traité', body: refunded ? 'Un remboursement part vers votre carte.' : 'Après examen, le paiement est versé à l’intervenant.', url: `/missions/${missionId}` })
    await sendPush([m.worker_id], { title: 'Signalement traité', body: refundPercent === 100 ? 'Le client est remboursé en totalité.' : 'Votre versement est libéré.', url: `/pro/missions/${missionId}` })
  }
  return json({ ok: true, message: paid ? undefined : 'Décision enregistrée. La banque n’a pas répondu : nouvel essai automatique sous 5 minutes.' })
}
