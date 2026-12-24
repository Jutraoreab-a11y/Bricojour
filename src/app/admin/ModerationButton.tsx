'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

/** Une action d'administration. `ask` : la raison ou la réponse est obligatoire et envoyée à la personne. */
export default function ModerationButton({ action, id, label, ask, danger, warning }: {
  action: string; id: string; label: string; ask?: string; danger?: boolean; warning?: string
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null)

  async function send() {
    setBusy(true); setNote(null)
    const res = await fetch('/api/admin/moderation', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, id, reason }) }).catch(() => null)
    const data = await res?.json().catch(() => null)
    setBusy(false)
    setNote({ ok: !!res?.ok, text: data?.message ?? 'Action impossible. Réessayez.' })
    if (res?.ok) { setOpen(false); setReason(''); router.refresh() }
  }

  if (!open) return (
    <div className="min-w-0">
      <button type="button" className={`btn-small border-2 ${danger ? 'border-alert/60 text-alert' : 'border-line'}`} onClick={() => { setOpen(true); setNote(null) }}>{label}</button>
      {note && <p role="status" className={`mt-2 text-sm ${note.ok ? 'text-ok' : 'text-alert'}`}>{note.text}</p>}
    </div>
  )
  return (
    <form className="w-full rounded-[16px] bg-concrete p-4" onSubmit={(e) => { e.preventDefault(); send() }}>
      {warning && <p className="mb-3 text-sm">{warning}</p>}
      {ask && <>
        <label className="label" htmlFor={`${action}-${id}`}>{ask}</label>
        <textarea id={`${action}-${id}`} className="field" rows={3} maxLength={1000} autoFocus value={reason} onChange={(e) => setReason(e.target.value)} />
        <p className="mt-1 text-xs text-mute">Ce texte est envoyé par e-mail à la personne.</p>
      </>}
      {note && <p className="error" role="alert">{note.text}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className="btn-small border-2 border-line" disabled={busy} onClick={() => setOpen(false)}>Fermer</button>
        <button className={`btn-small ${danger ? 'bg-alert text-night' : 'bg-hiviz text-night'}`} disabled={busy || (!!ask && reason.trim().length < 10)}>{busy ? 'Un instant…' : label}</button>
      </div>
    </form>
  )
}
