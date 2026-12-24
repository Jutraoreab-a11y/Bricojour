/**
 * Identité légale, assurance et état de préparation au lancement.
 * Tout se règle par variables d'environnement (FAUCONDEV › Déploiement › Variables),
 * sans modifier le code. Un redéploiement est nécessaire après modification.
 */

const env = (key: string) => (process.env[key] ?? '').trim()

export type Company = {
  nom_commercial: string
  siret: string
  ape: string
  societe: string
  forme: string
  capital: string
  rcs: string
  siege: string
  tva: string
  email: string
  telephone: string
  directeur: string
  mediateur: string
  dpo: string
  regime_tva: string
  delai_litige: string
  assureur: string
  contrat: string
  plafond: string
}

export function getCompany(): Company {
  // Sans e-mail publié, le point de contact est l'adresse postale de l'éditeur.
  const contact = env('COMPANY_EMAIL') || [env('COMPANY_NAME'), env('COMPANY_ADDRESS')].filter(Boolean).join(', ')
  return {
    nom_commercial: env('COMPANY_TRADE_NAME'),
    siret: env('COMPANY_SIRET'),
    ape: env('COMPANY_APE'),
    societe: env('COMPANY_NAME'),
    forme: env('COMPANY_LEGAL_FORM'),
    capital: env('COMPANY_CAPITAL'),
    rcs: env('COMPANY_REGISTRATION'),
    siege: env('COMPANY_ADDRESS'),
    tva: env('COMPANY_VAT_NUMBER'),
    email: contact,
    telephone: env('COMPANY_PHONE'),
    directeur: env('COMPANY_PUBLICATION_DIRECTOR'),
    mediateur: env('CONSUMER_MEDIATOR'),
    dpo: env('COMPANY_PRIVACY_EMAIL') || contact,
    regime_tva: env('COMPANY_VAT_REGIME'),
    delai_litige: env('DISPUTE_RESPONSE_DELAY') || '2 jours ouvrés',
    assureur: env('INSURANCE_INSURER'),
    contrat: env('INSURANCE_POLICY_NUMBER'),
    plafond: env('INSURANCE_COVER_LIMIT'),
  }
}

/** Les mentions d'assurance ne s'affichent que si un contrat réel est renseigné. */
export function insuranceActive() {
  const c = getCompany()
  return !!(c.assureur && c.contrat && c.plafond)
}

type Check = { label: string; ok: boolean; how: string; required: boolean }

/** Identité légale. Seules les informations `required` bloquent les paiements clients. */
function legalChecks(): Check[] {
  const c = getCompany()
  return [
    { label: 'Éditeur', ok: !!c.societe, how: 'COMPANY_NAME', required: true },
    { label: 'Forme juridique', ok: !!c.forme, how: 'COMPANY_LEGAL_FORM (ex. entreprise individuelle)', required: true },
    { label: 'Immatriculation (SIREN / RCS)', ok: !!c.rcs, how: 'COMPANY_REGISTRATION (ex. SIREN 123 456 789)', required: true },
    { label: 'Adresse du siège', ok: !!c.siege, how: 'COMPANY_ADDRESS', required: true },
    { label: 'E-mail de contact', ok: !!env('COMPANY_EMAIL'), how: 'COMPANY_EMAIL (sinon l’adresse postale est affichée)', required: false },
    { label: 'Téléphone', ok: !!c.telephone, how: 'COMPANY_PHONE', required: false },
    { label: 'Directeur de la publication', ok: !!c.directeur, how: 'COMPANY_PUBLICATION_DIRECTOR', required: true },
    { label: 'Médiateur de la consommation', ok: !!c.mediateur, how: 'CONSUMER_MEDIATOR (nom, adresse, site) : obligatoire par la loi', required: false },
    { label: 'Régime de TVA', ok: !!c.regime_tva, how: 'COMPANY_VAT_REGIME (ex. TVA non applicable, art. 293 B du CGI)', required: false },
  ]
}

export function launchChecklist(): { legal: Check[]; technical: Check[]; optional: Check[] } {
  const supabaseUrl = env('NEXT_PUBLIC_SUPABASE_URL')
  const c = getCompany()
  return {
    legal: legalChecks(),
    technical: [
      { label: 'Base de données', ok: !!supabaseUrl && !/placeholder|xxxx/.test(supabaseUrl), how: 'NEXT_PUBLIC_SUPABASE_URL', required: true },
      { label: 'Clé serveur de la base', ok: !!env('SUPABASE_SERVICE_ROLE_KEY'), how: 'SUPABASE_SERVICE_ROLE_KEY', required: true },
      { label: 'Clés Stripe', ok: !!env('STRIPE_SECRET_KEY') && !!env('NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY'), how: 'STRIPE_SECRET_KEY, NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY', required: true },
      { label: 'Webhooks Stripe', ok: !!env('STRIPE_WEBHOOK_SECRET') && !!env('STRIPE_CONNECT_WEBHOOK_SECRET'), how: 'STRIPE_WEBHOOK_SECRET, STRIPE_CONNECT_WEBHOOK_SECRET', required: true },
      { label: 'Tâche planifiée sécurisée', ok: !!env('CRON_SECRET'), how: 'CRON_SECRET', required: true },
      { label: 'Notifications aux intervenants', ok: !!env('NEXT_PUBLIC_VAPID_PUBLIC_KEY') && !!env('VAPID_PRIVATE_KEY') && !!env('VAPID_SUBJECT'), how: 'NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT', required: true },
    ],
    optional: [
      { label: 'Assurance RC Pro (sinon aucune mention d’assurance n’est affichée)', ok: insuranceActive(), how: 'INSURANCE_INSURER, INSURANCE_POLICY_NUMBER, INSURANCE_COVER_LIMIT', required: false },
      { label: 'Numéro de TVA intracommunautaire (si assujetti)', ok: !!c.tva, how: 'COMPANY_VAT_NUMBER', required: false },
      { label: 'E-mail dédié aux données personnelles', ok: !!env('COMPANY_PRIVACY_EMAIL'), how: 'COMPANY_PRIVACY_EMAIL (sinon COMPANY_EMAIL)', required: false },
    ],
  }
}

/**
 * Les paiements clients ne sont ouverts que si l'éditeur est identifié (nom, forme, SIREN, adresse, directeur).
 * BOOKINGS_ENABLED=false permet de les fermer volontairement (maintenance, pré-lancement).
 */
export function bookingsOpen() {
  if (env('BOOKINGS_ENABLED') === 'false') return false
  return legalChecks().every((c) => c.ok || !c.required)
}
