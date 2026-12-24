import { loadStripe } from '@stripe/stripe-js'

const KEY = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY
export const stripePromise = KEY ? loadStripe(KEY) : null

/** Formulaire de carte aux couleurs de Fabrico (mode sombre). */
export const stripeAppearance = {
  theme: 'night' as const,
  variables: { colorPrimary: '#F5C400', colorBackground: '#1A232D', colorText: '#F1F4F2', colorDanger: '#FF8F85', borderRadius: '16px', fontFamily: 'system-ui, sans-serif' },
}
