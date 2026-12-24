import { createClient, supabaseConfigured } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getStripe } from '@/lib/stripe'
import { dispatchMission } from '@/lib/matching'
import { HOLD_CENTS } from '@/lib/config'
import { isTestCode } from '@/lib/promo'
import { TERMS_VERSION } from '@/lib/legal'
import { bookingsOpen } from '@/lib/launch'
import { errorMessage, json, rateLimited, tooMany } from '@/lib/http'

const SLOTS = ['asap', 'morning', 'afternoon', 'evening']

/** Crée la mission puis bloque 50 € sur la carte (aucun débit). Avec le code de test, aucune carte n'est demandée. */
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

  if (isTest) {
    const admin = createAdminClient()
    const { error: testError } = await admin.from('missions').update({ is_test: true, status: 'searching' }).eq('id', mission.id)
    if (testError) return json({ message: errorMessage(testError) }, 400)
    await dispatchMission(mission.id)
    return json({ missionId: mission.id, test: true })
  }

  // Réduction fidélité demandée : vérifiée en base (100 points requis), invisible pour l'intervenant
  if (b.useLoyalty === true) {
    await supabase.rpc('use_loyalty_discount', { p_mission_id: mission.id })
  }

  try {
    const admin = createAdminClient()
    const stripe = getStripe()
    const { data: profile } = await admin.from('users').select('stripe_customer_id, full_name').eq('id', user.id).single()
    let customer = profile?.stripe_customer_id as string | null
    if (!customer) {
      const c = await stripe.customers.create({ email: user.email, name: profile?.full_name ?? undefined, metadata: { user_id: user.id } })
      customer = c.id
      await admin.from('users').update({ stripe_customer_id: customer }).eq('id', user.id)
    }

    const amount = HOLD_CENTS
    const pi = await stripe.paymentIntents.create({
      amount,
      currency: 'eur',
      customer,
      capture_method: 'manual',
      payment_method_types: ['card'],
      setup_future_usage: 'on_session', // le devis se paie ensuite d'un glissement
      transfer_group: mission.id,
      description: `Intervention ${cat.name}`,
      metadata: { mission_id: mission.id },
    }, { idempotencyKey: `mission-${mission.id}` })

    const { error: linkError } = await admin.from('missions')
      .update({ stripe_payment_intent_id: pi.id, authorized_amount_cents: amount }).eq('id', mission.id)
    if (linkError) throw linkError // sans ce lien, l'intervention ne pourrait jamais être encaissée
    return json({ missionId: mission.id, clientSecret: pi.client_secret, amount })
  } catch (e) {
    await createAdminClient().from('missions').update({ status: 'cancelled', cancelled_at: new Date().toISOString() }).eq('id', mission.id)
    return json({ message: `Paiement indisponible. ${errorMessage(e)}` }, 502)
  }
}
