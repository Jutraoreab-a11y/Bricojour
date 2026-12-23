'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { missionAction } from '@/components/ActionButton'

/** Signaler un problème : le motif est obligatoire, le versement est gelé aussitôt. */
export default function DisputeForm({ missionId }: { missionId: string }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (!open) return <button className="btn-ghost" onClick={() => setOpen(true)}>Signaler un problème</button>

  return (
    <form className="sheet" noValidate onSubmit={async (e) => {
      e.preventDefault()
      if (reason.trim().length < 10) { setError('Expliquez le problème en quelques mots.'); return }
      setBusy(true); setError('')
      const r = await missionAction(missionId, 'dispute', { reason: reason.trim() })
      setBusy(false)
      if (!r.ok) { setError(r.message ?? 'Signalement non envoyé.'); return }
      router.refresh()
    }}>
      <label htmlFor="reason" className="label">Que s’est-il passé ?</label>
      <textarea id="reason" className="field min-h-28" maxLength={1000} value={reason} onChange={(e) => { setReason(e.target.value); setError('') }} />
      <p className="mt-2 text-sm text-mute">L’argent reste gardé par Fabrico le temps que notre équipe examine la situation.</p>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="mt-4 grid grid-cols-[auto_1fr] gap-2">
        <button type="button" className="btn-ghost px-6" disabled={busy} onClick={() => setOpen(false)}>Retour</button>
        <button className="btn-primary" disabled={busy}>{busy ? 'Envoi…' : 'Envoyer le signalement'}</button>
      </div>
    </form>
  )
}
