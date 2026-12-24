import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { sendPush } from '@/lib/push'
import { dispatchMission } from '@/lib/matching'
import { closeQuotePayment, finalizeQuote, payQuote, releasePayment, settleMission, type PayResult } from '@/lib/payments'
import { formatEuros } from '@/lib/money'
import { MAX_EXPENSES, PROTECTION_HOURS } from '@/lib/config'
import { errorMessage, isUuid, json, logError, rateLimited, tooMany } from '@/lib/http'

const JUST_PAID = 'Le client vient d’accepter ce devis. La page se met à jour.'
const UNLOCK_MESSAGE: Record<string, string> = {
  faux: 'Ce n’est pas le bon code. Redemandez-le au client.',
  bloque: 'Trop d’essais. Réessayez dans 15 minutes.',
  pas_de_code: 'Le client n’a pas encore confirmé la fin de l’intervention.',
  indisponible: 'Cette mission n’attend pas de code.',
}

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
  // Lue avec le compte serveur : l'appelant doit être le client ou l'intervenant, sauf pour répondre à une offre.
  const { data: m } = await admin.from('missions').select('id, title, client_id, worker_id, stripe_payment_intent_id').eq('id', id).maybeSingle()
  const isClient = m?.client_id === user.id
  const isWorker = m?.worker_id === user.id
  if (!m || (!isClient && !isWorker && !['accept', 'decline'].includes(body.action))) {
    return json({ ok: false, message: 'Mission introuvable.' }, 404)
  }
  const toClient = (title: string, text: string) => sendPush([m.client_id], { title, body: text, url: `/missions/${id}` })
  const toWorker = async (title: string, text: string) => {
    if (m.worker_id) await sendPush([m.worker_id], { title, body: text, url: `/pro/missions/${id}` })
  }
  const call = async (fn: string, args: Record<string, unknown> = {}) => {
    const { data, error } = await supabase.rpc(fn, { p_mission_id: id, ...args })
    if (error) throw error
    return data
  }
  const ownQuote = async () => {
    if (!isClient || !isUuid(body.quoteId)) return null
    const { data } = await admin.from('mission_quotes').select('id, kind').eq('id', body.quoteId).eq('mission_id', id).maybeSingle()
    return data
  }
  const answerPayment = async (r: PayResult, kind: string) => {
    if (r.state === 'gone') return json({ ok: false, message: 'Ce devis a changé. Vérifiez le nouveau montant.' }, 409)
    if (r.state === 'paid') await toWorker(kind === 'initial' ? 'Devis accepté' : 'Supplément accepté', 'Le montant est garanti sur la carte du client. Vous pouvez travailler.')
    return json({ ok: true, ...r })
  }

  try {
    switch (body.action) {
      case 'accept': {
        if (!(await call('accept_mission'))) return json({ ok: false, message: 'Trop tard : un autre intervenant a accepté cette mission.' }, 409)
        await toClient('Intervenant trouvé', `Quelqu’un arrive pour « ${m.title} ». Vous pouvez lui écrire.`)
        return json({ ok: true })
      }
      case 'decline':
        await call('decline_mission')
        return json({ ok: true })
      case 'start':
        await call('start_mission')
        await toClient('Votre intervenant est sur place', 'Il regarde le problème et vous envoie son devis.')
        return json({ ok: true })
      case 'quote': {
        const materials = Array.isArray(body.materials)
          ? body.materials.slice(0, MAX_EXPENSES).map((e: { label?: unknown; amountCents?: unknown; photoPath?: unknown }) => ({
              label: String(e.label ?? '').trim().slice(0, 120),
              amount_cents: Math.round(Number(e.amountCents) || 0),
              photo_path: typeof e.photoPath === 'string' && e.photoPath.startsWith(`${user.id}/`) ? e.photoPath : null,
            }))
          : []
        const hours = Number(body.hours)
        if (!isWorker || !Number.isFinite(hours) || hours < 0 || hours > 12) return json({ ok: false, message: 'Durée invalide.' }, 400)
        if (!(await closeQuotePayment(id))) return json({ ok: false, message: JUST_PAID }, 409)
        const quoteId = await call('send_quote', { p_hours: hours, p_materials: materials, p_note: typeof body.note === 'string' ? body.note : null })
        const { data: q } = await admin.from('mission_quotes').select('kind, gross_amount').eq('id', quoteId).single()
        if (q) await toClient(q.kind === 'initial' ? 'Votre devis est prêt' : 'Supplément proposé', `${formatEuros(q.gross_amount)} : vérifiez, puis glissez pour accepter.`)
        return json({ ok: true })
      }
      case 'withdraw_quote':
        if (!isWorker) return json({ ok: false, message: 'Action impossible.' }, 403)
        if (!(await closeQuotePayment(id))) return json({ ok: false, message: JUST_PAID }, 409)
        await call('withdraw_quote')
        return json({ ok: true })
      case 'pay_quote': {
        const q = await ownQuote()
        if (!q) return json({ ok: false, message: 'Devis introuvable.' }, 404)
        const { data: claimed, error } = await supabase.rpc('claim_quote', { p_quote_id: q.id })
        if (error) throw error
        // Déjà réservé : un paiement est en cours, on reprend où il en est.
        return answerPayment(claimed ? await payQuote(q.id) : await finalizeQuote(q.id), q.kind)
      }
      case 'check_quote': {
        const q = await ownQuote()
        if (!q) return json({ ok: false, message: 'Devis introuvable.' }, 404)
        return answerPayment(await finalizeQuote(q.id), q.kind)
      }
      case 'refuse_quote': {
        const q = await ownQuote()
        if (!q) return json({ ok: false, message: 'Devis introuvable.' }, 404)
        if (!(await closeQuotePayment(id))) return json({ ok: false, message: 'Ce devis est déjà accepté.' }, 409)
        const { error } = await supabase.rpc('refuse_quote', { p_quote_id: q.id })
        if (error) throw error
        await toWorker(q.kind === 'initial' ? 'Devis refusé' : 'Supplément refusé', 'Parlez-en avec le client, puis envoyez un nouveau montant si besoin.')
        return json({ ok: true })
      }
      case 'finish':
        await call('finish_mission')
        await toClient('C’est terminé ?', `Dites si tout va bien : votre code déclenche le paiement. Sans réponse, il part dans ${PROTECTION_HOURS} h.`)
        return json({ ok: true })
      case 'confirm':
        await call('confirm_mission', { p_level: body.level, p_comment: typeof body.comment === 'string' ? body.comment : null })
        await toWorker('Le client est satisfait', 'Demandez-lui son code à 4 chiffres pour débloquer votre argent.')
        return json({ ok: true })
      case 'unlock': {
        const result = await call('unlock_payment', { p_code: String(body.code ?? '').slice(0, 10) }) as string
        if (result !== 'ok') return json({ ok: false, message: UNLOCK_MESSAGE[result] ?? 'Code refusé.' }, 400)
        // L'accord est acquis en base ; en cas d'échec bancaire, la tâche planifiée retente.
        await settleMission(id).catch((e) => logError(`paiement ${id}`, e))
        await toClient('Paiement effectué', 'Votre carte est débitée et votre intervenant est payé. Merci !')
        return json({ ok: true })
      }
      case 'dispute':
        if (isClient && !(await closeQuotePayment(id))) return json({ ok: false, message: 'Un supplément vient d’être accepté. Vérifiez puis recommencez.' }, 409)
        await call('dispute_completion', { p_reason: typeof body.reason === 'string' ? body.reason : '' })
        await toWorker('Client insatisfait', 'Le versement est suspendu le temps que notre équipe examine la situation.')
        return json({ ok: true })
      case 'cancel':
        if (isClient && !(await closeQuotePayment(id))) return json({ ok: false, message: 'Le devis est déjà accepté.' }, 409)
        await call('cancel_mission')
        await releasePayment(m.stripe_payment_intent_id)
        await toWorker('Mission annulée', `Le client a annulé « ${m.title} ».`)
        return json({ ok: true })
      case 'withdraw':
        if (isWorker && !(await closeQuotePayment(id))) return json({ ok: false, message: JUST_PAID }, 409)
        await call('withdraw_mission')
        await toClient('Nouvelle recherche', 'Votre intervenant ne peut plus venir. Nous en cherchons un autre.')
        await dispatchMission(id)
        return json({ ok: true })
      default:
        return json({ ok: false, message: 'Action inconnue.' }, 400)
    }
  } catch (e) {
    return json({ ok: false, message: errorMessage(e) }, 400)
  }
}
