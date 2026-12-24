'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import ActionButton, { missionAction } from '@/components/ActionButton'
import ReviewForm from '@/components/ReviewForm'
import SignedImage from '@/components/SignedImage'
import OnPlatformNotice from '@/components/OnPlatformNotice'
import StatusChip from '@/components/StatusChip'
import TestBadge from '@/components/TestBadge'
import { PROTECTION_HOURS, PROVIDER_FEE_LABEL } from '@/lib/config'
import { formatEuros, formatHours } from '@/lib/money'
import { SLOT_LABEL } from '@/lib/status'
import type { Expense, Mission, ProviderPayment, ProviderQuote } from '@/lib/types'
import QuoteEditor from './QuoteEditor'

const MAX_TOTAL_HOURS = 8 // aligné avec send_quote en base

export default function WorkerMission({ mission: m, clientName, chatOpen, hasReviewed, expenses, quotes, payment, userId }: {
  mission: Mission; clientName: string; chatOpen: boolean; hasReviewed: boolean; expenses: Expense[]
  quotes: ProviderQuote[]; payment: ProviderPayment | null; userId: string
}) {
  const [editing, setEditing] = useState(false)
  const maxHours = Number(m.categories?.max_hours ?? 4)
  const minHours = Number(m.min_billed_hours ?? 1)
  const paid = quotes.filter((q) => q.status === 'paid')
  const pending = quotes.find((q) => q.status === 'sent')
  const last = quotes[quotes.length - 1]
  const paidHours = paid.reduce((s, q) => s + Number(q.hours), 0)
  const net = paid.reduce((s, q) => s + q.net_amount, 0)
  const extra = paid.length > 0

  return (
    <div>
      <Link href="/pro" className="text-sm font-semibold text-plaster">Tableau de bord</Link>
      <div className="mt-2 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-mute">{m.categories?.name}</p>
          <h1 className="display mt-1 text-3xl lg:text-5xl">{m.title}</h1>
        </div>
        <StatusChip status={m.status} />
      </div>
      {m.is_test && <TestBadge className="mt-4" />}

      <div className="lg:mt-4 lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start lg:gap-12">
      <div className="lg:order-2">
      <div className="sheet mt-5 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div><p className="text-sm text-mute">Client</p><p className="font-bold">{clientName}</p></div>
          {chatOpen && <Link href={`/chat/${m.id}`} className="btn-small bg-ink text-night">Écrire</Link>}
        </div>
        <div className="border-t border-line pt-3">
          <p className="text-sm text-mute">Adresse, {SLOT_LABEL[m.slot].toLowerCase()}</p>
          <p className="font-semibold">{m.address}</p>
          <a className="mt-1 inline-block text-sm font-semibold text-plaster" target="_blank" rel="noreferrer"
            href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(m.address)}`}>Ouvrir l’itinéraire</a>
        </div>
        {m.description && <p className="whitespace-pre-line border-t border-line pt-3 text-sm">{m.description}</p>}
        {m.photo_paths.length > 0 && (
          <div className="grid grid-cols-3 gap-2 border-t border-line pt-3">
            {m.photo_paths.map((p) => <SignedImage key={p} bucket="mission-photos" path={p} alt="Photo du problème" className="aspect-square w-full rounded-[12px]" />)}
          </div>
        )}
      </div>
      {['matched', 'in_progress'].includes(m.status) && <OnPlatformNotice audience="worker" className="mt-4 hidden lg:block" />}
      </div>

      <div>
      {m.status === 'matched' && (
        <div className="mt-6">
          <ActionButton missionId={m.id} action="start" label="Je suis sur place" className="btn-primary" />
          <p className="mt-2 text-center text-xs text-mute">Ensuite : vous regardez, vous envoyez le devis, le client l’accepte, vous travaillez.</p>
        </div>
      )}

      {m.status === 'in_progress' && pending && (
        <section className="mt-6">
          <h2 className="text-xl font-bold">{pending.kind === 'initial' ? 'Devis envoyé' : 'Supplément envoyé'}</h2>
          <div className="sheet mt-3 text-sm">
            <p className="font-semibold">En attente du client, sur son téléphone.</p>
            <p className="mt-1 text-mute">{pending.kind === 'initial' ? 'Ne commencez pas avant son accord : cette page se met à jour toute seule.' : 'Le supplément compte seulement s’il l’accepte.'}</p>
            <p className="mt-3 border-t border-line pt-3">Pour vous : <strong>{formatEuros(pending.net_amount)}</strong></p>
          </div>
          <div className="mt-3"><ActionButton missionId={m.id} action="withdraw_quote" label="Retirer et modifier" className="btn-ghost" /></div>
        </section>
      )}

      {m.status === 'in_progress' && !pending && !extra && (
        <section className="mt-6">
          <h2 className="text-xl font-bold">Votre devis</h2>
          <p className="mb-3 mt-1 text-sm text-mute">Regardez le problème avec le client, puis indiquez le temps et le matériel. Son montant est garanti sur sa carte avant que vous commenciez.</p>
          {last?.status === 'refused' && <p className="error mb-3">Le client a refusé le devis précédent. Parlez-en avec lui, puis envoyez un nouveau montant.</p>}
          <QuoteEditor missionId={m.id} extra={false} rateCents={m.hourly_rate_cents} minHours={minHours} maxHours={maxHours}
            startHours={Math.min(maxHours, Math.max(minHours, Number(last?.hours ?? m.estimated_hours)))} onSent={() => setEditing(false)} />
        </section>
      )}

      {m.status === 'in_progress' && !pending && extra && (
        <section className="mt-6">
          <div className="sheet border-2 border-ok/40">
            <p className="font-bold text-ok">Devis accepté. Vous pouvez travailler.</p>
            <p className="mt-1 text-sm text-mute">Vos {formatEuros(net)} sont garantis sur la carte du client. Vous êtes payé à la fin, avec son code.</p>
          </div>
          {last?.status === 'refused' && !editing && <p className="error mt-3">Le client a refusé le supplément.</p>}
          {editing ? (
            <div className="mt-5">
              <h2 className="mb-3 text-xl font-bold">Supplément</h2>
              <QuoteEditor missionId={m.id} extra rateCents={m.hourly_rate_cents} minHours={0} maxHours={Math.max(0, MAX_TOTAL_HOURS - paidHours)} startHours={0} onSent={() => setEditing(false)} />
              <button className="btn-ghost mt-3" onClick={() => setEditing(false)}>Annuler</button>
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              <ActionButton missionId={m.id} action="finish" label="J’ai terminé" className="btn-primary" confirmText="Travail terminé ? Vous ne pourrez plus ajouter de supplément." />
              <button className="btn-ghost" onClick={() => setEditing(true)}>Il faut plus de temps ou de matériel</button>
            </div>
          )}
        </section>
      )}

      {m.status === 'awaiting_validation' && (
        <section className="mt-6">
          <h2 className="text-xl font-bold">Débloquer mes {formatEuros(net)}</h2>
          {m.confirmed_at
            ? <UnlockForm missionId={m.id} />
            : <p className="sheet mt-3 text-sm">Demandez au client d’ouvrir Fabrico et de dire si tout va bien. Il recevra un code à 4 chiffres à vous donner. Sans réponse de sa part, l’argent part tout seul au bout de {PROTECTION_HOURS} h.</p>}
        </section>
      )}

      {m.status === 'disputed' && (
        <p className="error mt-6">Le client a signalé un problème. Le versement est suspendu, notre équipe vous contacte rapidement.{m.dispute_reason && <span className="mt-2 block whitespace-pre-line font-normal">« {m.dispute_reason} »</span>}</p>
      )}
      {m.status === 'cancelled' && <p className="sheet mt-6 text-sm">Cette mission est annulée : aucun versement n’est prévu.</p>}

      {m.status === 'completed' && payment && (
        <div className="sheet mt-6">
          <p className={`font-semibold ${payment.transferred_at ? 'text-ok' : ''}`}>
            {m.is_test ? `Test réussi : ${formatEuros(payment.payout_amount)} auraient été versés.`
              : payment.transferred_at ? `${formatEuros(payment.payout_amount)} versés sur votre compte de paiement.`
              : `${formatEuros(payment.payout_amount)} en cours de versement.`}
          </p>
          {!m.is_test && payment.transferred_at && <p className="mt-1 text-sm text-mute">Le virement vers votre banque part ensuite automatiquement, en général sous quelques jours.</p>}
          {payment.payout_amount < net && <p className="mt-1 text-sm text-mute">Montant réduit après examen du signalement du client.</p>}
        </div>
      )}

      {paid.length > 0 && !editing && (
        <section className="sheet mt-6 text-sm" aria-label="Décompte">
          <h3 className="font-bold">Votre décompte</h3>
          {paid.map((q) => (
            <dl key={q.id} className="mt-3 space-y-2 border-t border-line pt-3">
              {q.kind === 'extra' && <p className="font-semibold">Supplément</p>}
              {q.labor_amount > 0 && <>
                <div className="flex justify-between gap-4"><dt className="text-mute">{formatHours(Number(q.hours))} × {formatEuros(m.hourly_rate_cents)}</dt><dd>{formatEuros(q.labor_amount)}</dd></div>
                <div className="flex justify-between gap-4"><dt className="text-mute">{PROVIDER_FEE_LABEL} (10 %)</dt><dd>− {formatEuros(q.platform_fee_provider)}</dd></div>
              </>}
              {expenses.filter((e) => e.quote_id === q.id).map((e) => <div key={e.id} className="flex justify-between gap-4"><dt className="min-w-0 break-words text-mute">{e.label}</dt><dd className="shrink-0">+ {formatEuros(e.amount_cents)}</dd></div>)}
            </dl>
          ))}
          <div className="mt-3 flex items-end justify-between gap-4 border-t border-line pt-3 font-bold"><span>Pour vous</span><span className="display text-xl">{formatEuros(net)}</span></div>
        </section>
      )}

      {m.status === 'completed' && !hasReviewed && !m.is_test && <div className="mt-6"><ReviewForm missionId={m.id} userId={userId} who={clientName} /></div>}

      {(m.status === 'matched' || (m.status === 'in_progress' && !extra)) && (
        <div className="mt-8"><ActionButton missionId={m.id} action="withdraw" label="Je ne peux pas faire cette mission" className="btn-ghost" confirmText="Rendre cette mission ? Elle sera proposée à un autre intervenant." /></div>
      )}
      </div>
      </div>
    </div>
  )
}

function UnlockForm({ missionId }: { missionId: string }) {
  const router = useRouter()
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return (
    <form className="sheet mt-3" onSubmit={async (e) => {
      e.preventDefault()
      setBusy(true); setError('')
      const r = await missionAction(missionId, 'unlock', { code })
      setBusy(false)
      if (!r.ok) { setError(r.message ?? 'Code refusé.'); setCode(''); return }
      router.refresh()
    }}>
      <label htmlFor="code" className="label">Le code à 4 chiffres du client</label>
      <input id="code" className="field text-center text-3xl font-bold tracking-[0.4em]" inputMode="numeric" autoComplete="off" maxLength={4} placeholder="••••"
        value={code} onChange={(e) => { setCode(e.target.value.replace(/\D/g, '')); setError('') }} />
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn-primary mt-4" disabled={busy || code.length !== 4}>{busy ? 'Vérification…' : 'Débloquer mon argent'}</button>
    </form>
  )
}
