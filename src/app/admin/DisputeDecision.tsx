'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

export default function DisputeDecision({ missionId }: { missionId: string }) {
  const router = useRouter()
  const [percent, setPercent] = useState('50')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const [choice, setChoice] = useState<{ percent: number; question: string } | null>(null)
  const decide = (percent: number, question: string) => { setChoice({ percent, question }); setError('') }

  async function send(refundPercent: number) {
    setBusy(true); setError('')
    const res = await fetch('/api/admin/disputes', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ missionId, refundPercent }),
    })
    const data = await res.json().catch(() => ({}))
    setBusy(false)
    if (!res.ok) { setError(data.message ?? 'Décision non enregistrée.'); return }
    setChoice(null)
    if (data.message) setError(data.message)
    router.refresh()
  }

  const share = Number(percent)
  const valid = Number.isInteger(share) && share > 0 && share < 100
  if (choice) return (
    <div className="mt-4 rounded-[16px] bg-concrete p-4">
      <p className="font-semibold" role="alert">{choice.question}</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button className="btn-ghost" disabled={busy} onClick={() => setChoice(null)}>Revenir</button>
        <button className="btn-primary" disabled={busy} onClick={() => send(choice.percent)}>{busy ? 'Un instant…' : 'Confirmer'}</button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  )
  return (
    <div className="mt-4 space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <button className="btn-ghost" disabled={busy} onClick={() => decide(100, 'Ne rien faire payer au client ? L’intervenant ne sera pas payé.')}>Ne rien facturer</button>
        <button className="btn-primary" disabled={busy} onClick={() => decide(0, 'Faire payer la totalité au client et verser l’intervenant ?')}>Payer l’intervenant</button>
      </div>
      <div className="flex items-end gap-2">
        <div className="w-28">
          <label className="label" htmlFor={`p-${missionId}`}>Réduction (%)</label>
          <input id={`p-${missionId}`} className="field" inputMode="numeric" maxLength={2} value={percent} onChange={(e) => setPercent(e.target.value.replace(/\D/g, ''))} />
        </div>
        <button className="btn-ghost" disabled={busy || !valid} onClick={() => decide(share, `Retirer ${share} % du total du client, et réduire le versement de l’intervenant d’autant ?`)}>Appliquer cette réduction</button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  )
}
