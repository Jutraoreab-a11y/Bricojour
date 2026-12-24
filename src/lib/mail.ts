import 'server-only'
import { headers } from 'next/headers'
import { APP_NAME } from './config'
import { logError } from './http'

const escape = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

/**
 * E-mail de service, envoyé par la messagerie de FAUCONDEV. Ne fait jamais échouer l'action
 * en cours : renvoie false si l'envoi n'est pas parti, pour que l'appelant puisse le dire.
 */
export async function sendMail(to: string | null | undefined, subject: string, paragraphs: string[]) {
  const api = /^(https?:\/\/[^/]+)\/s\/([^/]+)/.exec(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '')
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!to || !api || !key) return false
  const h = await headers()
  const host = h.get('x-forwarded-host') ?? h.get('host')
  const site = host ? `${h.get('x-forwarded-proto')?.split(',')[0] ?? 'https'}://${host}` : ''
  const footer = `Vous pensez que c’est une erreur ? Répondez-nous par la page Aide et contact${site ? ` : ${site}/aide` : ' du site'}. Une personne de l’équipe relira la décision.`
  const text = [...paragraphs, footer, `L’équipe ${APP_NAME}`]
  const html = `<div style="background:#0B0D12;color:#F4F1EA;padding:32px 20px;font-family:Arial,sans-serif"><div style="max-width:520px;margin:0 auto"><p style="color:#FFC800;font-size:20px;font-weight:bold;margin:0 0 20px">${APP_NAME}</p>${text.map((p) => `<p style="font-size:16px;line-height:1.5;margin:0 0 16px;white-space:pre-line">${escape(p)}</p>`).join('')}</div></div>`
  try {
    const res = await fetch(`${api[1]}/messages/v1/${api[2]}/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({ channel: 'email', to, subject, body: text.join('\n\n'), html, from_name: APP_NAME }),
      signal: AbortSignal.timeout(10_000),
    })
    if (!res.ok) throw new Error(`e-mail refusé (${res.status})`)
    return true
  } catch (e) {
    logError('e-mail', e)
    return false
  }
}
