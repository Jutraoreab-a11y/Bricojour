'use client'

import { useEffect, useRef, useState } from 'react'

const KEY = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY

/** Identité et IBAN, remplis dans Fabrico. Le formulaire est fourni par Stripe : ces données ne passent jamais par nos serveurs. */
export default function PayoutOnboarding({ firstSecret, fetchSecret, onExit }: {
  firstSecret: string; fetchSecret: () => Promise<string>; onExit: () => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const callbacks = useRef({ fetchSecret, onExit })
  callbacks.current = { fetchSecret, onExit }
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')

  useEffect(() => {
    let live = true
    let first: string | null = firstSecret
    const host = box.current
    ;(async () => {
      try {
        if (!KEY || !host) throw new Error('indisponible')
        const { loadConnectAndInitialize } = await import('@stripe/connect-js')
        if (!live) return
        const connect = loadConnectAndInitialize({
          publishableKey: KEY,
          locale: 'fr-FR',
          fetchClientSecret: async () => {
            if (first) { const s = first; first = null; return s }
            return callbacks.current.fetchSecret()
          },
          appearance: {
            overlays: 'dialog',
            variables: {
              colorPrimary: '#F5C400', buttonPrimaryColorText: '#141B22', colorBackground: '#1A232D', colorText: '#F1F4F2',
              colorSecondaryText: '#A5B1BD', colorBorder: '#34424F', formBackgroundColor: '#10161D', offsetBackgroundColor: '#253240',
              buttonSecondaryColorBackground: '#253240', buttonSecondaryColorText: '#F1F4F2', actionPrimaryColorText: '#86BAF0',
              colorDanger: '#FF8F85', borderRadius: '14px', fontFamily: 'system-ui, sans-serif',
            },
          },
        })
        const el = connect.create('account-onboarding')
        el.setOnExit(() => callbacks.current.onExit())
        el.setOnLoaderStart(() => live && setState('ready'))
        el.setOnLoadError(() => live && setState('failed'))
        host.replaceChildren(el)
      } catch { if (live) setState('failed') }
    })()
    return () => { live = false; host?.replaceChildren() }
  }, [firstSecret])

  return (
    <div className="mt-4">
      {state === 'loading' && <p className="text-sm text-mute">Ouverture du formulaire sécurisé…</p>}
      {state === 'failed' && <p className="error">Le formulaire ne s’ouvre pas. Rechargez la page, ou désactivez votre bloqueur de publicité.</p>}
      <div ref={box} />
    </div>
  )
}
