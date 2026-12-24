import 'server-only'
import { after } from 'next/server'
import webpush from 'web-push'
import { createAdminClient } from './supabase/admin'
import { logError } from './http'

let configured = false

/** Services de notification des navigateurs : le serveur n'appelle jamais une autre adresse. */
const PUSH_HOSTS = /(^|\.)(googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$/
export function isPushEndpoint(v: unknown): v is string {
  if (typeof v !== 'string' || v.length > 1000) return false
  try { const u = new URL(v); return u.protocol === 'https:' && !u.port && PUSH_HOSTS.test(u.hostname) } catch { return false }
}

export type PushPayload = { title: string; body: string; url: string }

/** Part après la réponse : un service de notification lent ne fait jamais attendre l'utilisateur. */
export async function sendPush(userIds: string[], payload: PushPayload) {
  if (!userIds.length || !process.env.VAPID_PRIVATE_KEY) return
  after(() => deliver(userIds, payload).catch((e) => logError('notification', e)))
}

async function deliver(userIds: string[], payload: PushPayload) {
  if (!configured) {
    webpush.setVapidDetails(
      process.env.VAPID_SUBJECT!,
      process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
      process.env.VAPID_PRIVATE_KEY!,
    )
    configured = true
  }
  const admin = createAdminClient()
  const { data: subs } = await admin.from('push_subscriptions').select('*').in('user_id', userIds)

  await Promise.all(
    (subs ?? []).filter((s) => isPushEndpoint(s.endpoint)).map(async (s) => {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify(payload),
          { TTL: 60 * 30, urgency: 'high', timeout: 10_000 },
        )
      } catch (e: unknown) {
        const code = (e as { statusCode?: number }).statusCode
        if (code === 404 || code === 410) {
          await admin.from('push_subscriptions').delete().eq('id', s.id)
        }
      }
    }),
  )
}
