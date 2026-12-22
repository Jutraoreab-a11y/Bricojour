import { NextResponse } from 'next/server'

export const json = (data: unknown, status = 200) => NextResponse.json(data, { status })

const GENERIC = 'Une erreur est survenue. Réessayez.'

/**
 * Message affichable. Seules les règles métier écrites en base (raise exception, code P0001)
 * sont montrées ; toute autre erreur (SQL, Stripe, réseau) reste côté serveur.
 */
export function errorMessage(e: unknown) {
  const err = e as { code?: unknown; message?: unknown } | null
  if (err && typeof err === 'object' && err.code === 'P0001' && typeof err.message === 'string') return err.message
  logError('api', e)
  return GENERIC
}

/** Journal serveur : message seul, sans données personnelles ni pile d'appels. */
export function logError(where: string, e: unknown) {
  const message = e && typeof e === 'object' && 'message' in e ? String((e as { message: unknown }).message) : 'inconnue'
  process.stderr.write(`[fabrico] ${where} : ${message.slice(0, 300)}\n`)
}

/** Adresse publique du site, même derrière un proxy (sinon l'adresse interne du conteneur). */
export function publicOrigin(req: Request) {
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host')
  if (!host) return new URL(req.url).origin
  const proto = req.headers.get('x-forwarded-proto')?.split(',')[0] ?? new URL(req.url).protocol.replace(':', '')
  return `${proto}://${host}`
}

/** Chemin interne uniquement : jamais un autre site. */
export const safePath = (path: string | null | undefined, fallback = '/') =>
  path && /^\/(?![/\\])/.test(path) ? path : fallback

export const isUuid = (v: unknown): v is string =>
  typeof v === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v)

const hits = new Map<string, { n: number; reset: number }>()

/** Limite de requêtes par clé (mémoire du serveur). Renvoie true si la limite est dépassée. */
export function rateLimited(key: string, max: number, windowMs = 60_000) {
  const now = Date.now()
  if (hits.size > 5000) for (const [k, v] of hits) if (v.reset < now) hits.delete(k)
  const h = hits.get(key)
  if (!h || h.reset < now) { hits.set(key, { n: 1, reset: now + windowMs }); return false }
  return ++h.n > max
}

export const tooMany = () => json({ ok: false, message: 'Trop de tentatives. Patientez une minute.' }, 429)
