import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { dispatchMission } from '@/lib/matching'
import { MAX_RADIUS_KM } from '@/lib/config'
import { errorMessage, json, logError, rateLimited, tooMany } from '@/lib/http'

/** Disponibilité, point de départ et rayon. La liste des missions proposées est refaite aussitôt. */
export async function POST(req: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return json({ message: 'Session expirée. Reconnectez-vous.' }, 401)
  if (rateLimited(`zone:${user.id}`, 20)) return tooMany()

  const b = (await req.json().catch(() => null)) ?? {}
  const values: Record<string, unknown> = {}
  if (b.address !== undefined) {
    const { label, lat, lng } = b.address ?? {}
    if (typeof label !== 'string' || label.trim().length < 3 || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      return json({ message: 'Adresse invalide.' }, 400)
    }
    values.base_address = label.trim().slice(0, 300)
    values.base_location = `SRID=4326;POINT(${lng} ${lat})`
  }
  if (b.radiusKm !== undefined) {
    if (!Number.isInteger(b.radiusKm) || b.radiusKm < 2 || b.radiusKm > MAX_RADIUS_KM) return json({ message: `Choisissez entre 2 et ${MAX_RADIUS_KM} km.` }, 400)
    values.service_radius_km = b.radiusKm
  }
  if (typeof b.available === 'boolean') values.is_available = b.available
  if (!Object.keys(values).length) return json({ message: 'Rien à enregistrer.' }, 400)

  const { data: me, error } = await supabase.from('users').update(values).eq('id', user.id).eq('role', 'worker')
    .select('is_available, base_location').maybeSingle()
  if (error || !me) return json({ message: error ? errorMessage(error) : 'Réservé aux intervenants.' }, 400)
  if (me.is_available && !me.base_location) {
    await supabase.from('users').update({ is_available: false }).eq('id', user.id)
    return json({ message: 'Indiquez d’abord votre point de départ.', needsAddress: true }, 409)
  }

  const admin = createAdminClient()
  const { error: clearError } = await admin.from('proposals').delete().eq('worker_id', user.id).eq('status', 'notified')
  if (clearError) logError('zone', clearError)
  if (me.is_available) {
    const { data: open } = await admin.from('missions').select('id').eq('status', 'searching').order('searching_since', { ascending: false }).limit(50)
    for (const m of open ?? []) await dispatchMission(m.id, user.id)
  }
  return json({ ok: true })
}
