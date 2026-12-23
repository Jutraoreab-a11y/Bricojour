'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

export default function DisputeDecision({ missionId }: { missionId: string }) {
  const router = useRouter()
  const [percent, setPercent] = useState('50')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function decide(refundPercent: number, question: string) {
    if (!window.confirm(question)) return
    setBusy(true); setError('')
    const res = await fetch('/api/admin/disputes', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ missionId, refundPercent }),
    })
    const data = await res.json().catch(() => ({}))
    setBusy(false)
    if (!res.ok) { setError(data.message ?? 'Décision non enregistrée.'); return }
    if (data.message) window.alert(data.message)
    router.refresh()
  }

  const share = Number(percent)
  const valid = Number.isInteger(share) && share > 0 && share < 100
  return (
    <div className="mt-4 space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <button className="btn-ghost" disabled={busy} onClick={() => decide(100, 'Rembourser le client en totalité ? L’intervenant ne sera pas payé.')}>Tout rembourser</button>
        <button className="btn-primary" disabled={busy} onClick={() => decide(0, 'Verser l’intervenant en totalité ? Le client ne sera pas remboursé.')}>Payer l’intervenant</button>
      </div>
      <div className="flex items-end gap-2">
        <div className="w-28">
          <label className="label" htmlFor={`p-${missionId}`}>Part (%)</label>
          <input id={`p-${missionId}`} className="field" inputMode="numeric" maxLength={2} value={percent} onChange={(e) => setPercent(e.target.value.replace(/\D/g, ''))} />
        </div>
        <button className="btn-ghost" disabled={busy || !valid} onClick={() => decide(share, `Rembourser ${share} % au client et verser le reste à l’intervenant ?`)}>Rembourser cette part</button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  )
}
