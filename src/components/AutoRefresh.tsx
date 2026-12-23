'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

/** Relit la page serveur à intervalle régulier, seulement quand elle est à l'écran, et dès qu'on y revient. */
export default function AutoRefresh({ seconds = 10 }: { seconds?: number }) {
  const router = useRouter()
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === 'visible') router.refresh() }
    const t = setInterval(refresh, seconds * 1000)
    document.addEventListener('visibilitychange', refresh)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', refresh) }
  }, [router, seconds])
  return null
}
