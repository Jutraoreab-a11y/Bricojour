import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getStripe } from '@/lib/stripe'
import { errorMessage, json, logError, publicOrigin, rateLimited, tooMany } from '@/lib/http'
import { TERMS_VERSION } from '@/lib/legal'

/**
 * Crée (si besoin) le compte de versement de l'intervenant et ouvre sa vérification dans Fabrico
 * (composant intégré de Stripe). Si Stripe la refuse, un lien vers sa page prend le relais.
 */
export async function POST(req: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return json({ message: 'Session expirée.' }, 401)
  if (rateLimited(`connect:${user.id}`, 10)) return tooMany()

  const body = (await req.json().catch(() => null)) ?? {}
  if (body.acceptTerms !== true) return json({ message: 'Acceptez les conditions générales pour continuer.' }, 400)
  if (body.acceptIncomeDeclaration !== true) return json({ message: 'Engagez-vous à déclarer vos revenus pour continuer.' }, 400)

  const admin = createAdminClient()
  const now = new Date().toISOString()
  const { data: me } = await admin.from('users').select('role, stripe_account_id, full_name').eq('id', user.id).single()
  if (me?.role !== 'worker') return json({ message: 'Réservé aux intervenants.' }, 403)
  await admin.from('users').update({ terms_version: TERMS_VERSION, terms_accepted_at: now, income_declaration_accepted_at: now }).eq('id', user.id)

  try {
    const stripe = getStripe()
    let account = me.stripe_account_id as string | null
    if (!account) {
      const a = await stripe.accounts.create({
        type: 'express',
        country: 'FR',
        email: user.email,
        business_type: 'individual',
        capabilities: { transfers: { requested: true } },
        business_profile: { product_description: 'Petits travaux et dépannage à domicile' },
        metadata: { user_id: user.id },
      })
      account = a.id
      await admin.from('users').update({ stripe_account_id: account, kyc_status: 'pending' }).eq('id', user.id)
    }

    try {
      const session = await stripe.accountSessions.create({ account, components: { account_onboarding: { enabled: true } } })
      return json({ clientSecret: session.client_secret })
    } catch (e) {
      logError('inscription intégrée', e)
    }

    const origin = process.env.NEXT_PUBLIC_SITE_URL ?? publicOrigin(req)
    const link = await stripe.accountLinks.create({
      account,
      type: 'account_onboarding',
      refresh_url: `${origin}/pro/inscription`,
      return_url: `${origin}/pro/inscription`,
    })
    return json({ url: link.url })
  } catch (e) {
    return json({ message: errorMessage(e) }, 502)
  }
}
