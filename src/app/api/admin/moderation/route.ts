import { createAdminClient } from '@/lib/supabase/admin'
import { dispatchMission } from '@/lib/matching'
import { settleMission } from '@/lib/payments'
import { sendMail } from '@/lib/mail'
import { currentAdmin, emailOf, logAction } from '@/lib/moderation'
import { errorMessage, isUuid, json, logError, rateLimited, tooMany } from '@/lib/http'

const ACCOUNT_BLOCKED = 'Le compte de la personne est bloqué.'
const NO_MAIL = ' L’e-mail n’est pas parti : prévenez la personne autrement.'

/** Bloquer, réactiver ou supprimer. Une décision défavorable exige une raison, envoyée à la personne. */
export async function POST(req: Request) {
  const adminId = await currentAdmin()
  if (!adminId) return json({ message: 'Accès refusé.' }, 403)
  if (rateLimited(`moderation:${adminId}`, 60)) return tooMany()

  const { action, id, reason: raw } = (await req.json().catch(() => null)) ?? {}
  if (!isUuid(id)) return json({ message: 'Demande invalide.' }, 400)
  const reason = typeof raw === 'string' ? raw.trim().slice(0, 1000) : ''
  if (['block_user', 'block_mission', 'remove_mission', 'reply_support'].includes(action) && reason.length < 10) {
    return json({ message: 'Écrivez au moins 10 caractères : ce texte est envoyé à la personne.' }, 400)
  }
  const admin = createAdminClient()
  const done = (message: string, sent: boolean) => json({ ok: true, message: message + (sent ? ' La personne est prévenue par e-mail.' : NO_MAIL) })

  try {
    switch (action) {
      case 'block_user':
      case 'unblock_user': {
        const { data: u } = await admin.from('users').select('role, worker_status, blocked_at').eq('id', id).maybeSingle()
        if (!u) return json({ message: 'Compte introuvable.' }, 404)
        if (u.role === 'admin') return json({ message: 'Un compte administrateur ne se bloque pas ici.' }, 403)
        const block = action === 'block_user'
        const { error } = await admin.from('users').update(block
          ? { blocked_at: new Date().toISOString(), blocked_reason: reason, is_available: false }
          : { blocked_at: null, blocked_reason: null, ...(u.worker_status === 'suspended' ? { worker_status: 'active' } : {}) }).eq('id', id)
        if (error) throw error
        // Ferme aussi ses sessions et refuse toute nouvelle connexion.
        const { error: banError } = await admin.auth.admin.updateUserById(id, { ban_duration: block ? '876000h' : 'none' })
        if (banError) throw banError
        // Ses demandes ouvertes suivent le compte.
        if (block) {
          await admin.from('missions').update({ blocked_at: new Date().toISOString(), blocked_reason: ACCOUNT_BLOCKED }).eq('client_id', id).eq('status', 'searching').is('blocked_at', null)
          await admin.from('proposals').delete().eq('worker_id', id).eq('status', 'notified')
        } else {
          const { data: back } = await admin.from('missions').update({ blocked_at: null, blocked_reason: null, searching_since: new Date().toISOString() })
            .eq('client_id', id).eq('status', 'searching').eq('blocked_reason', ACCOUNT_BLOCKED).select('id')
          for (const m of back ?? []) await dispatchMission(m.id)
        }
        const { count } = await admin.from('missions').select('id', { count: 'exact', head: true })
          .or(`client_id.eq.${id},worker_id.eq.${id}`).in('status', ['matched', 'in_progress', 'awaiting_validation'])
        const sent = await sendMail(await emailOf(id), block ? 'Votre compte Fabrico est bloqué' : 'Votre compte Fabrico est réactivé', block
          ? ['Bonjour,', 'Nous avons bloqué votre compte. Vous ne pouvez plus vous connecter, publier de demande ni accepter de mission.', `Raison : ${reason}`]
          : ['Bonjour,', u.role === 'worker' ? 'Votre compte est de nouveau actif. Repassez « Disponible » dans votre espace pour recevoir des missions.' : 'Votre compte est de nouveau actif. Vous pouvez vous connecter normalement.'])
        await logAction({ admin_id: adminId, action, user_id: id, reason: reason || null, email_sent: sent })
        return done(`${block ? 'Compte bloqué.' : 'Compte réactivé.'}${block && count ? ` ${count} intervention(s) en cours à vérifier dans « Annonces ».` : ''}`, sent)
      }

      case 'block_mission':
      case 'unblock_mission': {
        const block = action === 'block_mission'
        const q = admin.from('missions').update(block
          ? { blocked_at: new Date().toISOString(), blocked_reason: reason }
          : { blocked_at: null, blocked_reason: null, searching_since: new Date().toISOString() }).eq('id', id).eq('status', 'searching')
        const { data: m, error } = await (block ? q.is('blocked_at', null) : q.not('blocked_at', 'is', null)).select('id, title, client_id').maybeSingle()
        if (error) throw error
        if (!m) return json({ message: block ? 'Seule une demande qui cherche un intervenant peut être suspendue. Sinon, supprimez-la.' : 'Cette demande n’est pas suspendue.' }, 409)
        if (!block) {
          const { data: owner } = await admin.from('users').select('blocked_at').eq('id', m.client_id).single()
          if (owner?.blocked_at) {
            await admin.from('missions').update({ blocked_at: new Date().toISOString(), blocked_reason: ACCOUNT_BLOCKED }).eq('id', id)
            return json({ message: 'Réactivez d’abord le compte de la personne.' }, 409)
          }
          await dispatchMission(id)
        }
        const sent = await sendMail(await emailOf(m.client_id), block ? 'Votre demande Fabrico est suspendue' : 'Votre demande Fabrico est de nouveau visible', block
          ? ['Bonjour,', `Votre demande « ${m.title} » est suspendue. Les intervenants ne la voient plus pour le moment.`, `Raison : ${reason}`]
          : ['Bonjour,', `Votre demande « ${m.title} » est de nouveau proposée aux intervenants proches.`])
        await logAction({ admin_id: adminId, action, user_id: m.client_id, mission_id: id, reason: reason || null, email_sent: sent })
        return done(block ? 'Demande suspendue.' : 'Demande réactivée.', sent)
      }

      case 'remove_mission': {
        const { data: m } = await admin.from('missions').select('title, client_id, worker_id, transactions(captured_at)').eq('id', id).maybeSingle()
        if (!m) return json({ message: 'Demande introuvable.' }, 404)
        const { error } = await admin.rpc('admin_remove_mission', { p_mission_id: id, p_reason: reason })
        if (error) throw error
        await settleMission(id).catch((e) => logError(`paiement ${id}`, e)) // sinon la tâche planifiée retente
        const debited = !!([m.transactions].flat()[0] as { captured_at: string | null } | undefined)?.captured_at
        const sent = await sendMail(await emailOf(m.client_id), 'Votre demande Fabrico est supprimée', [
          'Bonjour,', `Nous avons supprimé votre demande « ${m.title} ».`, `Raison : ${reason}`,
          debited ? 'La somme déjà débitée vous est remboursée en totalité.' : 'Rien n’est débité sur votre carte.'])
        if (m.worker_id) await sendMail(await emailOf(m.worker_id), 'Une mission Fabrico est supprimée', [
          'Bonjour,', `La mission « ${m.title} » que vous aviez acceptée est supprimée par notre équipe. Ne vous déplacez pas, et arrêtez l’intervention si elle a commencé.`, 'Aucun versement n’est prévu pour cette mission.'])
        await logAction({ admin_id: adminId, action, user_id: m.client_id, mission_id: id, reason, email_sent: sent })
        return done('Demande supprimée.', sent)
      }

      case 'reply_support': {
        const { data: s } = await admin.from('support_requests').select('id, email, subject, message, user_id').eq('id', id).eq('status', 'open').maybeSingle()
        if (!s) return json({ message: 'Ce message est déjà traité.' }, 409)
        const sent = await sendMail(s.email, `Réponse à votre message : ${s.subject}`, ['Bonjour,', reason, `Votre message : « ${s.message.slice(0, 500)} »`])
        if (!sent) return json({ message: 'L’e-mail n’est pas parti. Votre réponse n’est pas enregistrée, réessayez.' }, 502)
        const { error } = await admin.from('support_requests').update({ status: 'closed', reply: reason, answered_at: new Date().toISOString() }).eq('id', id)
        if (error) throw error
        await logAction({ admin_id: adminId, action, user_id: s.user_id, reason, email_sent: true })
        return json({ ok: true, message: 'Réponse envoyée.' })
      }

      case 'close_support': {
        const { error } = await admin.from('support_requests').update({ status: 'closed', answered_at: new Date().toISOString() }).eq('id', id).eq('status', 'open')
        if (error) throw error
        return json({ ok: true, message: 'Message classé sans réponse.' })
      }
      default:
        return json({ message: 'Action inconnue.' }, 400)
    }
  } catch (e) {
    return json({ message: errorMessage(e) }, 400)
  }
}
