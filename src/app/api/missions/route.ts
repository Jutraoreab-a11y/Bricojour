import { createClient, supabaseConfigured } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { dispatchMission } from '@/lib/matching'
import { isTestCode } from '@/lib/promo'
import { TERMS_VERSION } from '@/lib/legal'
import { bookingsOpen } from '@/lib/launch'
import { errorMessage, json, rateLimited, tooMany } from '@/lib/http'

const SLOTS = ['asap', 'morning', 'afternoon', 'evening']

/** Publie une demande : gratuit et sans carte. Le client ne paie qu'une fois les travaux faits. */
export async function POST(req: Request) {
  if (!bookingsOpen()) {
    return json({ message: 'Les réservations ne sont pas encore ouvertes. Revenez très bientôt.' }, 503)
  }
  if (!supabaseConfigured()) {
    return json({ message: 'Le service de réservation est momentanément indisponible.' }, 503)
  }
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return json({ message: 'Connectez-vous pour réserver.' }, 401)
  if (rateLimited(`mission:${user.id}`, 5)) return tooMany()

  const b = await req.json().catch(() => null)
  const lat = Number(b?.lat), lng = Number(b?.lng), hours = Number(b?.estimatedHours)
  if (!b || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return json({ message: 'Adresse invalide.' }, 400)
  }
  if (typeof b.title !== 'string' || b.title.trim().length < 3) return json({ message: 'Décrivez le problème en quelques mots.' }, 400)
  if (!Number.isFinite(hours) || hours <= 0 || hours > 12) return json({ message: 'Durée invalide.' }, 400)
  if (typeof b.address !== 'string' || b.address.trim().length < 5) return json({ message: 'Adresse invalide.' }, 400)
  if (!SLOTS.includes(b.slot)) return json({ message: 'Créneau invalide.' }, 400)
  if (b.acceptTerms !== true) return json({ message: 'Acceptez les conditions générales pour réserver.' }, 400)

  const promo = typeof b.promoCode === 'string' ? b.promoCode.trim() : ''
  if (promo && rateLimited(`promo:${user.id}`, 10, 600_000)) return tooMany()
  const isTest = !!promo && isTestCode(promo)
  if (promo && !isTest) return json({ message: 'Ce code promo n’existe pas.' }, 400)

  const { data: cat } = await supabase.from('categories').select('*').eq('id', b.categoryId).eq('is_active', true).maybeSingle()
  if (!cat) return json({ message: 'Ce type de travaux n’est pas proposé.' }, 400)

  const photoPaths = Array.isArray(b.photoPaths)
    ? b.photoPaths.filter((p: unknown) => typeof p === 'string' && p.startsWith(`${user.id}/`)).slice(0, 5)
    : []

  const { data: mission, error } = await supabase.from('missions').insert({
    client_id: user.id,
    category_id: cat.id,
    title: b.title.trim().slice(0, 120),
    description: typeof b.description === 'string' ? b.description.trim().slice(0, 2000) || null : null,
    address: b.address.trim().slice(0, 300),
    location: `SRID=4326;POINT(${lng} ${lat})`,
    photo_paths: photoPaths,
    estimated_hours: hours,
    slot: b.slot,
    hourly_rate_cents: cat.hourly_rate_cents, // écrasé par le trigger : prix imposé
    terms_version: TERMS_VERSION,
    terms_accepted_at: new Date().toISOString(),
    express_execution_requested: true,
  }).select('id').single()
  if (error || !mission) return json({ message: errorMessage(error) }, 400)

  // Réduction fidélité demandée : vérifiée en base (100 points requis), invisible pour l'intervenant
  if (!isTest && b.useLoyalty === true) await supabase.rpc('use_loyalty_discount', { p_mission_id: mission.id })

  // Les intervenants proches sont prévenus tout de suite.
  const admin = createAdminClient()
  const { error: openError } = await admin.from('missions').update({ is_test: isTest, status: 'searching' }).eq('id', mission.id)
  if (openError) return json({ message: errorMessage(openError) }, 400)
  await dispatchMission(mission.id)
  return json({ missionId: mission.id })
}
