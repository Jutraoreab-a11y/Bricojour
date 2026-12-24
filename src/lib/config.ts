export const APP_NAME = 'Fabrico'
/** Commission prélevée sur la main-d'œuvre de l'intervenant (−10 %). Aligné avec send_quote en base. */
export const PLATFORM_FEE_RATE = 0.1
/** Frais ajoutés au client, sur la main-d'œuvre uniquement. */
export const CLIENT_FEE_RATE = 0.1
/** Libellé côté client (+10 %). Ne jamais lui montrer la commission de l'intervenant. */
export const CLIENT_FEE_LABEL = 'Frais de service et de mise en relation'
/** Libellé côté intervenant (−10 %). Ne jamais afficher les frais client à l'intervenant. */
export const PROVIDER_FEE_LABEL = 'Commission de service Fabrico'
/**
 * Programme de fidélité client (valeurs à garder alignées avec la migration 20261104000009) :
 * 1 point par euro payé hors matériel ; dès 100 points, −10 % sur main-d'œuvre + frais de service.
 * La réduction est prise sur la marge Fabrico, jamais sur le versement à l'intervenant.
 */
export const LOYALTY = { pointsPerEuro: 1, threshold: 100, discountRate: 0.1 } as const
/** Zone d'intervention maximale, en km (aligné avec la contrainte en base). */
export const MAX_RADIUS_KM = 100
/** Nombre maximum de lignes de matériel par devis. */
export const MAX_EXPENSES = 10
/** Délai du client pour répondre après la fin ; ensuite l'intervenant est payé (aligné avec la migration 20261224000014). */
export const PROTECTION_HOURS = 48
/** Au-delà, une demande sans intervenant est annulée. */
export const SEARCH_TIMEOUT_HOURS = 4
/** Géocodeur officiel (Base Adresse Nationale, Géoplateforme IGN). */
export const GEOCODER_URL = 'https://data.geopf.fr/geocodage'
