'use client'

import { useState } from 'react'

/** Champ mot de passe avec bouton Afficher / Masquer. */
export default function PasswordField({ id, label, value, onChange, autoComplete, help }: {
  id: string; label: string; value: string; onChange: (v: string) => void
  autoComplete: 'current-password' | 'new-password'; help?: string
}) {
  const [shown, setShown] = useState(false)
  return (
    <div className="mt-4">
      <label htmlFor={id} className="label">{label}</label>
      <div className="relative">
        <input id={id} type={shown ? 'text' : 'password'} className="field pr-28" autoComplete={autoComplete} maxLength={72}
          autoCapitalize="none" spellCheck={false} aria-describedby={help ? `${id}-help` : undefined}
          value={value} onChange={(e) => onChange(e.target.value)} />
        <button type="button" onClick={() => setShown(!shown)} aria-label={shown ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
          className="absolute inset-y-0 right-1 min-w-11 rounded-full px-3 text-sm font-semibold text-plaster">
          {shown ? 'Masquer' : 'Afficher'}
        </button>
      </div>
      {help && <p id={`${id}-help`} className="mt-1.5 text-sm text-mute">{help}</p>}
    </div>
  )
}
