'use client'

import Link from 'next/link'
import ActionButton from '@/components/ActionButton'
import PushBanner from '@/components/PushBanner'
import QuotePayment, { QuoteLines } from '@/components/QuotePayment'
import SatisfactionForm from '@/components/SatisfactionForm'
import OnPlatformNotice from '@/components/OnPlatformNotice'
import SignedImage from '@/components/SignedImage'
import Stars from '@/components/Stars'
import StatusChip from '@/components/StatusChip'
import TestBadge from '@/components/TestBadge'
import { PROTECTION_HOURS } from '@/lib/config'
import { formatEuros } from '@/lib/money'
import { CLIENT_STEPS, clientStepIndex, SLOT_LABEL } from '@/lib/status'
import type { ClientPayment, ClientQuote, Expense, Mission, PublicProfile } from '@/lib/types'

export default function ClientMission({ mission: m, worker, chat, expenses, quotes, code, payment, supportEmail, pointsEarned }: {
  mission: Mission
  worker: PublicProfile | null
  chat: { id: string; closes_at: string | null } | null
  expenses: Expense[]
  quotes: ClientQuote[]
  code: string | null
  payment: ClientPayment | null
  supportEmail?: string
  pointsEarned: number
}) {
  const paid = quotes.filter((q) => q.status === 'paid')
  const pending = quotes.find((q) => q.status === 'sent')
  const paidTotal = paid.reduce((s, q) => s + q.gross_amount, 0)
  const materialsOf = (q: ClientQuote) => expenses.filter((e) => e.quote_id === q.id)
  const stepIdx = clientStepIndex(m.status, paid.length > 0)
  const chatOpen = chat && (!chat.closes_at || new Date(chat.closes_at) > new Date())
  const deadline = m.finished_at
    ? new Date(new Date(m.finished_at).getTime() + PROTECTION_HOURS * 3600_000)
        .toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' })
    : null
  const cancellable = ['pending_payment', 'searching', 'matched'].includes(m.status) || (m.status === 'in_progress' && !paid.length)

  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-mute">{m.categories?.name}</p>
          <h1 className="display mt-1 text-3xl lg:text-5xl">{m.title}</h1>
        </div>
        <StatusChip status={m.status} />
      </div>
      {m.is_test && <TestBadge className="mt-4" />}

      {m.status !== 'cancelled' && (
        <ol className="mt-6 grid grid-cols-5 gap-1 lg:gap-3" aria-label="Avancement">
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
        <p className="sheet mt-6 text-sm">Cette demande n’a pas été publiée. Annulez-la et recommencez : il n’y a plus de carte à enregistrer.</p>
      )}

      {m.status === 'searching' && m.blocked_at && (
        <div className="sheet mt-6 text-sm"><p className="font-semibold">Votre demande est suspendue par notre équipe.</p>{m.blocked_reason && <p className="mt-1 text-mute">{m.blocked_reason}</p>}<Link href="/aide" className="mt-3 inline-flex min-h-11 items-center font-semibold text-plaster underline">Nous écrire</Link></div>
      )}

      {m.status === 'searching' && !m.blocked_at && (
        <div className="mt-6">
          <PushBanner text="Activez les alertes pour savoir dès qu’un intervenant accepte." />
          <div className="sheet">
            <div className="tape -mx-5 -mt-5 mb-4 h-4 animate-pulse rounded-t-[20px]" aria-hidden />
            <p className="font-semibold">Les intervenants proches sont prévenus.</p>
            <p className="mt-1 text-sm text-mute">Le premier qui accepte vient chez vous {SLOT_LABEL[m.slot].toLowerCase()}. Sans réponse dans les 4 heures, la demande s’annule toute seule, sans frais.</p>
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

      {m.status === 'matched' && (
        <p className="sheet mt-4 text-sm">Il arrive. Sur place, il regarde le problème et vous envoie son devis ici. Rien n’est débité avant la fin des travaux.</p>
      )}

      {m.status === 'in_progress' && !pending && (
        <div className="sheet mt-4 text-sm">
          {paid.length ? (
            <><p className="font-semibold">Devis accepté : {formatEuros(paidTotal)}{m.is_test ? '.' : ' réservés sur votre carte, non débités.'}</p><p className="mt-1 text-mute">Votre intervenant travaille. Vous payez à la fin, quand vous confirmez que tout va bien.</p></>
          ) : (
            <><p className="font-semibold">Votre intervenant est sur place.</p><p className="mt-1 text-mute">Montrez-lui le problème. Son devis s’affichera ici, avec le temps et le matériel prévus.</p></>
          )}
        </div>
      )}

      {m.status === 'in_progress' && pending && (
        <QuotePayment key={pending.id} missionId={m.id} quote={pending} materials={materialsOf(pending)} rateCents={m.hourly_rate_cents} isTest={m.is_test} />
      )}

      {m.status === 'awaiting_validation' && (code ? (
        <section className="mt-6">
          <h2 className="text-xl font-bold">Votre code de fin</h2>
          <div className="sheet mt-3 text-center">
            <p className="display text-6xl tracking-[0.2em] text-hiviz" aria-label={`Code ${code.split('').join(' ')}`}>{code}</p>
            <p className="mt-3 text-sm">Donnez ce code à votre intervenant : votre carte est alors débitée et il est payé.</p>
            {deadline && <p className="mt-1 text-sm text-mute">S’il ne le saisit pas, le paiement part tout seul {deadline}.</p>}
          </div>
        </section>
      ) : (
        <section className="mt-6">
          <h2 className="text-xl font-bold">Travaux réalisés ?</h2>
          <p className="mb-3 mt-1 text-sm text-mute">
            Vérifiez le travail avec votre intervenant, puis donnez votre avis.{deadline && <> Sans réponse avant <strong className="text-ink">{deadline}</strong>, votre carte est débitée et il est payé.</>}
          </p>
          <SatisfactionForm missionId={m.id} />
        </section>
      ))}

      {m.status === 'disputed' && (
        <div className="sheet mt-6 text-sm">
          <p className="font-semibold">Votre signalement est entre les mains de notre équipe.</p>
          <p className="mt-1 text-mute">Rien n’est versé à l’intervenant en attendant. {payment?.captured_at ? `Vos ${formatEuros(payment.gross_amount)} sont gardés par Fabrico jusqu’à la décision.` : 'Votre carte n’est pas débitée. Si l’examen dure, le montant réservé peut être débité et gardé par Fabrico jusqu’à la décision.'}</p>
          {m.dispute_reason && <p className="mt-3 whitespace-pre-line border-t border-line pt-3">{m.dispute_reason}</p>}
        </div>
      )}

      {m.status === 'cancelled' && (
        <div className="sheet mt-6 text-sm">
          <p>
            {payment?.captured_at && payment.refund_amount > 0 && !m.is_test
              ? <><strong>{formatEuros(payment.refund_amount)} remboursés</strong> sur votre carte. Votre banque les affiche en général sous 5 à 10 jours.</>
              : m.is_test ? 'Cette demande test est annulée.' : 'Cette demande est annulée. Rien n’a été débité.'}
          </p>
          {m.removed_reason && <p className="mt-3 whitespace-pre-line border-t border-line pt-3"><strong>Motif de notre équipe :</strong> {m.removed_reason}</p>}
          <Link href="/reserver" className="btn-primary mt-4">Refaire une demande</Link>
        </div>
      )}

      {m.status === 'completed' && (
        <div className="sheet mt-6">
          <p className="font-semibold text-ok">Terminé. Merci d’avoir utilisé Fabrico.</p>
          {payment && payment.refund_amount > 0 && (
            <p className="mt-2 text-sm font-semibold text-ok">Après votre signalement, vous payez {formatEuros(payment.gross_amount - payment.refund_amount)} au lieu de {formatEuros(payment.gross_amount)}.</p>
          )}
          {pointsEarned > 0 && (
            <p className="mt-3 rounded-[12px] bg-ok/10 px-3 py-2 text-sm font-semibold text-ok">
              + {pointsEarned} points fidélité gagnés. <Link href="/client/dashboard" className="underline">Voir mon solde</Link>
            </p>
          )}
        </div>
      )}

      {paid.length > 0 && (
        <section className="mt-6">
          <h2 className="text-xl font-bold">{m.status === 'completed' ? 'Ce que vous avez payé' : 'Votre devis accepté'}</h2>
          <div className="sheet mt-3">
            {paid.map((q, i) => (
              <div key={q.id} className={i ? 'mt-4 border-t border-line pt-4' : ''}>
                {paid.length > 1 && <p className="mb-3 text-sm font-bold">{q.kind === 'initial' ? 'Devis' : 'Supplément'}</p>}
                <QuoteLines quote={q} materials={materialsOf(q)} rateCents={m.hourly_rate_cents} />
              </div>
            ))}
            <div className="mt-4 flex items-end justify-between gap-4 border-t border-line pt-4">
              <span className="font-bold">Total{m.is_test ? ' (test, non débité)' : ''}</span>
              <span className="display whitespace-nowrap text-2xl">{formatEuros(paidTotal)}</span>
            </div>
          </div>
        </section>
      )}

      {['matched', 'in_progress'].includes(m.status) && (
        <OnPlatformNotice audience="client" supportEmail={supportEmail} className="mt-6" />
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

      {cancellable && (
        <div className="mt-8">
          <ActionButton missionId={m.id} action="cancel" label="Annuler la demande" className="btn-ghost"
            confirmText="Annuler cette demande ?" />
        </div>
      )}
      </aside>
      </div>
    </div>
  )
}
