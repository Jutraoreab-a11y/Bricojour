'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import ActionButton, { missionAction } from '@/components/ActionButton'
import DisputeForm from '@/components/DisputeForm'
import PushBanner from '@/components/PushBanner'
import ReviewForm from '@/components/ReviewForm'
import OnPlatformNotice from '@/components/OnPlatformNotice'
import SignedImage from '@/components/SignedImage'
import Stars from '@/components/Stars'
import StatusChip from '@/components/StatusChip'
import SwipeToConfirm from '@/components/SwipeToConfirm'
import { CLIENT_FEE_LABEL, PROTECTION_HOURS } from '@/lib/config'
import { formatEuros, formatHours } from '@/lib/money'
import { CLIENT_STEPS, clientStepIndex, SLOT_LABEL } from '@/lib/status'
import type { ClientAmounts, ClientPayment, Expense, Mission, PublicProfile } from '@/lib/types'

export default function ClientMission({ mission: m, worker, chat, hasReviewed, expenses, amounts, payment, userId, supportEmail, pointsEarned }: {
  mission: Mission
  worker: PublicProfile | null
  chat: { id: string; closes_at: string | null } | null
  hasReviewed: boolean
  expenses: Expense[]
  amounts: ClientAmounts | null
  payment: ClientPayment | null
  userId: string
  supportEmail?: string
  pointsEarned: number
}) {
  const router = useRouter()
  const [error, setError] = useState('')
  const stepIdx = clientStepIndex(m.status)
  const chatOpen = chat && (!chat.closes_at || new Date(chat.closes_at) > new Date())
  const materialTotal = expenses.reduce((s, e) => s + e.amount_cents, 0)
  const clientFee = amounts?.client_fee_cents ?? Math.round(m.labor_cents * 0.2)
  const discount = amounts?.discount_cents ?? 0
  const total = m.labor_cents + clientFee - discount + materialTotal

  const deadline = payment?.captured_at
    ? new Date(new Date(payment.captured_at).getTime() + PROTECTION_HOURS * 3600_000)
        .toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' })
    : null

  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-mute">{m.categories?.name}</p>
          <h1 className="display mt-1 text-3xl lg:text-5xl">{m.title}</h1>
        </div>
        <StatusChip status={m.status} />
      </div>

      {m.status !== 'cancelled' && (
        <ol className="mt-6 grid grid-cols-4 gap-1 lg:gap-3" aria-label="Avancement">
          {CLIENT_STEPS.map((s, i) => (
            <li key={s} className="text-[11px] font-semibold leading-tight lg:text-sm">
              <div className={`mb-1.5 h-1.5 rounded-full ${i <= stepIdx ? 'bg-hiviz' : 'bg-line'}`} />
              <span className={i <= stepIdx ? 'text-ink' : 'text-mute'}>{s}</span>
            </li>
          ))}
        </ol>
      )}

      <div className="lg:mt-4 lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start lg:gap-12">
      <div>
      {m.status === 'pending_payment' && (
        <p className="sheet mt-6 text-sm">Nous attendons la confirmation de votre banque. Cette page se met à jour toute seule.</p>
      )}

      {m.status === 'searching' && (
        <div className="mt-6">
          <PushBanner text="Activez les alertes pour savoir dès qu’un intervenant accepte." />
          <div className="sheet">
            <div className="tape -mx-5 -mt-5 mb-4 h-4 animate-pulse rounded-t-[20px]" aria-hidden />
            <p className="font-semibold">Les intervenants proches sont prévenus.</p>
            <p className="mt-1 text-sm text-mute">Le premier qui accepte vient chez vous {SLOT_LABEL[m.slot].toLowerCase()}. Sans réponse dans les 4 heures, la demande est annulée et votre carte libérée.</p>
          </div>
        </div>
      )}

      {worker && ['matched', 'in_progress', 'awaiting_validation', 'completed', 'disputed'].includes(m.status) && (
        <div className="sheet mt-6 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm text-mute">Votre intervenant</p>
            <p className="text-lg font-bold">{worker.full_name ?? 'Intervenant'}</p>
            <Stars value={Number(worker.rating_avg)} count={worker.rating_count} />
          </div>
          {chatOpen && <Link href={`/chat/${m.id}`} className="btn-small bg-ink text-night">Écrire</Link>}
        </div>
      )}

      {['matched', 'in_progress', 'awaiting_validation'].includes(m.status) && (
        <OnPlatformNotice audience="client" supportEmail={supportEmail} className="mt-4" />
      )}

      {m.status === 'awaiting_validation' && m.actual_hours != null && (
        <section className="mt-6">
          <h2 className="text-xl font-bold">Tout est OK ?</h2>
          <p className="mt-1 text-sm text-mute">
            {deadline
              ? <>Votre paiement est gardé par Fabrico. Vérifiez le travail, les heures et le matériel : sans signalement avant le <strong className="text-ink">{deadline}</strong>, l’intervenant est payé automatiquement.</>
              : 'Votre paiement est en cours d’encaissement. Il restera gardé par Fabrico jusqu’à votre confirmation.'}
          </p>
          <dl className="sheet mt-3 space-y-3 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-mute">
                Main-d’œuvre : {formatHours(Number(m.billed_hours))} à {formatEuros(m.hourly_rate_cents)}/h
                {Number(m.actual_hours) < Number(m.billed_hours) && (
                  <span className="block text-xs">{formatHours(Number(m.actual_hours))} réalisées, minimum facturé {formatHours(Number(m.min_billed_hours))}</span>
                )}
              </dt>
              <dd className="font-semibold">{formatEuros(m.labor_cents)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-mute">{CLIENT_FEE_LABEL} (20 %)</dt>
              <dd className="font-semibold">{formatEuros(clientFee)}</dd>
            </div>
            {discount > 0 && (
              <div className="flex justify-between gap-4 text-ok">
                <dt>Réduction fidélité (−10 %)</dt>
                <dd className="font-semibold">− {formatEuros(discount)}</dd>
              </div>
            )}
            {expenses.length > 0 && (
              <div className="border-t border-line pt-3">
                <dt className="font-semibold text-ink">Matériel imprévu</dt>
                <dd className="mt-1 text-xs text-mute">Refacturé au prix du ticket, sans frais. En cas de désaccord, signalez un problème.</dd>
                <ul className="mt-3 space-y-3">
                  {expenses.map((e) => (
                    <li key={e.id} className="flex items-center gap-3">
                      <SignedImage bucket="material-receipts" path={e.photo_path} alt={`Justificatif : ${e.label}`} className="h-16 w-16 shrink-0 rounded-[10px]" />
                      <span className="flex-1 font-medium">{e.label}</span>
                      <span className="font-semibold">{formatEuros(e.amount_cents)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className="flex justify-between gap-4 border-t border-line pt-3 text-base">
              <dt className="font-bold">{payment?.captured_at ? 'Payé, gardé par Fabrico' : 'À payer'}</dt>
              <dd className="display shrink-0 whitespace-nowrap text-2xl">{formatEuros(total)}</dd>
            </div>
          </dl>
          <div className="mt-4">
            <SwipeToConfirm
              label="Glissez : tout est OK"
              onConfirm={async () => {
                setError('')
                const r = await missionAction(m.id, 'validate')
                if (!r.ok) { setError(r.message ?? 'Validation impossible.'); return false }
                router.refresh()
                return true
              }}
            />
          </div>
          {error && <p className="error">{error}</p>}
          <div className="mt-3">
            <DisputeForm missionId={m.id} />
          </div>
        </section>
      )}

      {m.status === 'disputed' && (
        <div className="sheet mt-6 text-sm">
          <p className="font-semibold">Votre signalement est entre les mains de notre équipe.</p>
          <p className="mt-1 text-mute">{formatEuros(payment?.gross_amount ?? total)} restent gardés par Fabrico : rien n’est versé à l’intervenant en attendant.</p>
          {m.dispute_reason && <p className="mt-3 whitespace-pre-line border-t border-line pt-3">{m.dispute_reason}</p>}
        </div>
      )}

      {m.status === 'cancelled' && (
        <p className="sheet mt-6 text-sm">
          {payment && payment.refund_amount > 0
            ? <><strong>{formatEuros(payment.refund_amount)} remboursés</strong> sur votre carte. Votre banque les affiche en général sous 5 à 10 jours.</>
            : 'Cette demande est annulée. Votre carte est libérée, rien n’a été débité.'}
        </p>
      )}

      {m.status === 'completed' && (
        <section className="mt-6 space-y-4">
          <div className="sheet">
            <p className="text-sm text-mute">Montant payé</p>
            <p className="display text-3xl">{formatEuros(amounts?.client_total_cents ?? total)}</p>
            <p className="mt-1 text-sm text-mute">
              {formatHours(Number(m.billed_hours))} de main-d’œuvre ({formatEuros(m.labor_cents)}), {formatEuros(clientFee)} de frais de service et de mise en relation{m.material_status === 'approved' ? ` et ${formatEuros(m.material_cents)} de matériel imprévu` : ''}{discount > 0 ? `, moins ${formatEuros(discount)} de réduction fidélité` : ''}.
            </p>
            {payment && payment.refund_amount > 0 && (
              <p className="mt-3 text-sm font-semibold text-ok">{formatEuros(payment.refund_amount)} vous ont été remboursés après votre signalement.</p>
            )}
            {pointsEarned > 0 && (
              <p className="mt-3 rounded-[12px] bg-ok/10 px-3 py-2 text-sm font-semibold text-ok">
                + {pointsEarned} points fidélité gagnés. <Link href="/client/dashboard" className="underline">Voir mon solde</Link>
              </p>
            )}
          </div>
          {!hasReviewed && <ReviewForm missionId={m.id} userId={userId} who={worker?.full_name ?? 'votre intervenant'} />}
        </section>
      )}

      </div>
      <aside className="lg:mt-6 lg:rounded-[24px] lg:border lg:border-line lg:bg-surface lg:p-6">
      <section className="mt-8 lg:mt-0">
        <h2 className="font-bold">Votre demande</h2>
        <p className="mt-2 text-sm text-mute">{m.address}</p>
        {m.description && <p className="mt-2 whitespace-pre-line text-sm">{m.description}</p>}
        {m.photo_paths.length > 0 && (
          <div className="mt-3 grid grid-cols-3 gap-2">
            {m.photo_paths.map((p) => <SignedImage key={p} bucket="mission-photos" path={p} alt="Photo du problème" className="aspect-square w-full rounded-[12px]" />)}
          </div>
        )}
      </section>

      {(m.status === 'pending_payment' || m.status === 'searching') && (
        <div className="mt-8">
          <ActionButton missionId={m.id} action="cancel" label="Annuler la demande" className="btn-ghost"
            confirmText="Annuler la demande et libérer votre carte ?" />
        </div>
      )}
      </aside>
      </div>
    </div>
  )
}
