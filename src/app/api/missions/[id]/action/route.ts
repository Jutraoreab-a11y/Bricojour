import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { sendPush } from '@/lib/push'
import { releasePayment, settleMission } from '@/lib/payments'
import { formatEuros } from '@/lib/money'
import { PROTECTION_HOURS } from '@/lib/config'
import { errorMessage, isUuid, json, logError, rateLimited, tooMany } from '@/lib/http'

/** Toutes les transitions de mission passent par ici (RPC sécurisées + effets de bord). */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return json({ ok: false, message: 'Session expirée. Reconnectez-vous.' }, 401)
  if (!isUuid(id)) return json({ ok: false, message: 'Mission introuvable.' }, 404)
  if (rateLimited(`action:${user.id}`, 40)) return tooMany()

  const body = (await req.json().catch(() => null)) ?? {}
  const admin = createAdminClient()
  const load = async () => (await admin.from('missions').select('*').eq('id', id).single()).data

  // L'étape est acquise en base ; en cas d'échec bancaire, la tâche planifiée retente.
  const settle = () => settleMission(id).catch((e) => logError(`paiement ${id}`, e))

  try {
    switch (body.action) {
      case 'accept': {
        const { data, error } = await supabase.rpc('accept_mission', { p_mission_id: id })
        if (error) throw error
        if (!data) return json({ ok: false, message: 'Trop tard : un autre intervenant a accepté cette mission.' }, 409)
        const m = await load()
        if (m) await sendPush([m.client_id], { title: 'Intervenant trouvé', body: `Quelqu’un arrive pour « ${m.title} ». Vous pouvez lui écrire.`, url: `/missions/${id}` })
        return json({ ok: true })
      }
      case 'decline': {
        const { error } = await supabase.rpc('decline_mission', { p_mission_id: id })
        if (error) throw error
        return json({ ok: true })
      }
      case 'start': {
        const { error } = await supabase.rpc('start_mission', { p_mission_id: id })
        if (error) throw error
        const m = await load()
        if (m) await sendPush([m.client_id], { title: 'Intervention démarrée', body: 'Votre intervenant est sur place.', url: `/missions/${id}` })
        return json({ ok: true })
      }
      case 'complete': {
        const hours = Number(body.hours)
        if (!Number.isFinite(hours) || hours <= 0 || hours > 12) return json({ ok: false, message: 'Durée invalide.' }, 400)
        const expenses = Array.isArray(body.expenses)
          ? body.expenses.slice(0, 10).map((e: { label?: unknown; amountCents?: unknown; photoPath?: unknown }) => ({
              label: String(e.label ?? '').trim().slice(0, 120),
              amount_cents: Math.round(Number(e.amountCents) || 0),
              photo_path: typeof e.photoPath === 'string' && e.photoPath.startsWith(`${user.id}/`) ? e.photoPath : null,
            }))
          : []
        const { error } = await supabase.rpc('submit_completion', {
          p_mission_id: id,
          p_actual_hours: hours,
          p_expenses: expenses,
        })
        if (error) throw error
        await settle()
        const { data: t } = await admin.from('transactions').select('client_id, gross_amount').eq('mission_id', id).single()
        if (t) await sendPush([t.client_id], { title: 'Tout est OK ?', body: `Intervention terminée : ${formatEuros(t.gross_amount)}. Confirmez, ou signalez un problème sous ${PROTECTION_HOURS} h.`, url: `/missions/${id}` })
        return json({ ok: true })
      }
      case 'validate': {
        const { error } = await supabase.rpc('validate_completion', { p_mission_id: id })
        if (error) throw error
        await settle()
        const m = await load()
        if (m?.worker_id) await sendPush([m.worker_id], { title: 'Paiement libéré', body: `${formatEuros(m.worker_payout_cents)} en route vers votre compte.`, url: `/pro/missions/${id}` })
        return json({ ok: true })
      }
      case 'dispute': {
        const { error } = await supabase.rpc('dispute_completion', { p_mission_id: id, p_reason: typeof body.reason === 'string' ? body.reason : '' })
        if (error) throw error
        const m = await load()
        if (m?.worker_id) await sendPush([m.worker_id], { title: 'Problème signalé', body: 'Le versement est suspendu le temps que notre équipe examine la situation.', url: `/pro/missions/${id}` })
        return json({ ok: true })
      }
      case 'cancel': {
        const { error } = await supabase.rpc('cancel_mission', { p_mission_id: id })
        if (error) throw error
        const m = await load()
        await releasePayment(m?.stripe_payment_intent_id ?? null)
        return json({ ok: true })
      }
      default:
        return json({ ok: false, message: 'Action inconnue.' }, 400)
    }
  } catch (e) {
    return json({ ok: false, message: errorMessage(e) }, 400)
  }
}
