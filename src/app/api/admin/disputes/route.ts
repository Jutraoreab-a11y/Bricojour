import { sendMail } from '@/lib/mail'
import { currentAdmin, emailOf, logAction } from '@/lib/moderation'
import { createAdminClient } from '@/lib/supabase/admin'
import { settleMission } from '@/lib/payments'
import { sendPush } from '@/lib/push'
import { errorMessage, isUuid, json, logError } from '@/lib/http'

/** Décision du support : 0 % = versement à l'intervenant, 100 % = remboursement total, sinon partage. */
export async function POST(req: Request) {
  const adminId = await currentAdmin()
  if (!adminId) return json({ message: 'Accès refusé.' }, 403)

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

  const { data: m } = await admin.from('missions').select('title, client_id, worker_id').eq('id', missionId).single()
  if (m) {
    const refunded = refundPercent > 0
    const client = refunded ? (refundPercent === 100 ? 'Vous ne payez rien pour cette intervention. Une somme déjà débitée vous est remboursée.' : `Votre total est réduit de ${refundPercent} %.`) : 'Après examen, l’intervention est facturée en totalité.'
    const worker = refundPercent === 100 ? 'Le client ne paie rien et aucun versement n’est prévu.' : refunded ? `Votre versement part, réduit de ${refundPercent} %.` : 'Votre versement part en totalité.'
    await sendMail(await emailOf(m.client_id), 'Votre signalement Fabrico est traité', ['Bonjour,', `Nous avons examiné votre signalement sur « ${m.title} ».`, client])
    await sendMail(await emailOf(m.worker_id), 'Le signalement sur votre mission Fabrico est traité', ['Bonjour,', `Nous avons examiné le signalement sur « ${m.title} ».`, worker])
    await logAction({ admin_id: adminId, action: 'resolve_dispute', user_id: m.client_id, mission_id: missionId, reason: `Réduction client : ${refundPercent} %` })
    await sendPush([m.client_id], { title: 'Signalement traité', body: refunded ? refundPercent === 100 ? 'Vous ne payez rien pour cette intervention.' : `Votre total est réduit de ${refundPercent} %.` : 'Après examen, l’intervention est facturée en totalité.', url: `/missions/${missionId}` })
    await sendPush([m.worker_id], { title: 'Signalement traité', body: refundPercent === 100 ? 'Après examen, le client ne paie rien et aucun versement n’est prévu.' : refunded ? `Votre versement part, réduit de ${refundPercent} %.` : 'Votre versement part en totalité.', url: `/pro/missions/${missionId}` })
  }
  return json({ ok: true, message: paid ? undefined : 'Décision enregistrée. La banque n’a pas répondu : nouvel essai automatique sous 5 minutes.' })
}
