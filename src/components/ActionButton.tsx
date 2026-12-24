'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

/** Réponse de l'API : `state` et `clientSecret` ne servent qu'au paiement d'un devis. */
export async function missionAction(missionId: string, action: string, extra: Record<string, unknown> = {}) {
  const res = await fetch(`/api/missions/${missionId}/action`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...extra }),
  })
  const data = await res.json().catch(() => ({}))
  return { ok: res.ok && data.ok !== false, message: data.message as string | undefined, state: data.state as 'paid' | 'action' | 'card' | undefined, clientSecret: data.clientSecret as string | undefined, refused: data.refused === true }
}

export default function ActionButton({ missionId, action, label, busyLabel, className = 'btn-dark', confirmText, onDone }: {
  missionId: string
  action: string
  label: string
  busyLabel?: string
  className?: string
  confirmText?: string
  onDone?: () => void
}) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [asking, setAsking] = useState(false)
  return (
    <div>
      {asking && <p className="mb-3 text-sm font-semibold" role="alert">{confirmText}</p>}
      <div className={asking ? 'grid grid-cols-2 gap-2' : ''}>
      {asking && <button type="button" className="btn-ghost" disabled={busy} onClick={() => setAsking(false)}>Non, revenir</button>}
      <button className={className} disabled={busy} onClick={async () => {
        if (confirmText && !asking) { setAsking(true); return }
        setBusy(true); setError('')
        const r = await missionAction(missionId, action)
        setBusy(false); setAsking(false)
        if (!r.ok) { setError(r.message ?? 'Action impossible.'); return }
        onDone?.()
        router.refresh()
      }}>
        {busy ? busyLabel ?? 'Un instant…' : asking ? 'Oui, confirmer' : label}
      </button>
      </div>
      {error && <p className="error">{error}</p>}
    </div>
  )
}
