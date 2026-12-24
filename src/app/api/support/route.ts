import { getSessionUser } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { json, logError, rateLimited, tooMany } from '@/lib/http'

/** Message au support, avec ou sans compte (une personne bloquée doit pouvoir contester). */
export async function POST(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim() ?? 'inconnue'
  if (rateLimited(`support:${ip}`, 4, 600_000) || rateLimited('support:tous', 60, 600_000)) return tooMany()
  const b = (await req.json().catch(() => null)) ?? {}
  const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
  if (text(b.website, 100)) return json({ ok: true }) // champ piège, invisible pour une personne
  const { user } = await getSessionUser()
  const email = (user?.email ?? text(b.email, 254)).toLowerCase()
  const subject = text(b.subject, 120), message = text(b.message, 3000)
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return json({ message: 'Entrez une adresse e-mail valide pour recevoir la réponse.' }, 400)
  if (subject.length < 3) return json({ message: 'Choisissez un sujet.' }, 400)
  if (message.length < 10) return json({ message: 'Expliquez votre question en quelques mots.' }, 400)
  const { error } = await createAdminClient().from('support_requests').insert({ user_id: user?.id ?? null, email, subject, message })
  if (error) { logError('support', error); return json({ message: 'Message non envoyé. Réessayez.' }, 500) }
  return json({ ok: true })
}
