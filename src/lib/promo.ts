import 'server-only'
import { timingSafeEqual } from 'node:crypto'

/**
 * Code qui rend tout le parcours gratuit, pour essayer Fabrico sans argent réel.
 * Le code vit dans la variable TEST_PROMO_CODE (jamais dans ce dépôt public) : la vider le désactive.
 */
export function isTestCode(code: string) {
  const expected = (process.env.TEST_PROMO_CODE ?? '').trim().toUpperCase()
  const a = Buffer.from(code.trim().toUpperCase()), b = Buffer.from(expected)
  return expected.length > 0 && a.length === b.length && timingSafeEqual(a, b)
}

/** Le champ « code promo » ne s'affiche que si un code existe. */
export const promoEnabled = () => !!process.env.TEST_PROMO_CODE?.trim()
