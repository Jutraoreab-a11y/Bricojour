import { notFound } from 'next/navigation'
import Page from '@/components/Page'
import { getSessionUser } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { formatEuros } from '@/lib/money'
import AdminDecision from './AdminDecision'
import DisputeDecision from './DisputeDecision'
import { bookingsOpen, launchChecklist } from '@/lib/launch'

export const metadata = { title: 'Administration' }

export default async function Admin() {
  const { supabase, user } = await getSessionUser()
  const { data: me } = await supabase.from('users').select('role').eq('id', user!.id).single()
  if (me?.role !== 'admin') notFound()

  const admin = createAdminClient()
  const checklist = launchChecklist()
  const open = bookingsOpen()
  const [{ data: pending }, { data: disputes }, { data: tx }] = await Promise.all([
    admin.from('worker_categories').select('worker_id, category_id, created_at, users(full_name), categories(name)').eq('status', 'pending').order('created_at'),
    admin.from('missions').select('id, title, dispute_reason, disputed_at, transactions(gross_amount, net_provider_payout, status)').eq('status', 'disputed').order('disputed_at'),
    admin.from('transactions').select('status, gross_amount, net_provider_payout, payout_amount, refund_amount, released_at, captured_at'),
  ])

  const totals = (tx ?? []).reduce(
    (acc, t) => ({
      gross: acc.gross + (t.captured_at ? t.gross_amount : 0),
      held: acc.held + (t.captured_at && !t.released_at ? t.gross_amount : 0),
      refunded: acc.refunded + t.refund_amount,
      margin: acc.margin + (t.captured_at && t.released_at ? t.gross_amount - t.refund_amount - (t.payout_amount ?? t.net_provider_payout) : 0),
      failed: acc.failed + (t.status === 'failed' ? 1 : 0),
    }),
    { gross: 0, held: 0, refunded: 0, margin: 0, failed: 0 },
  )

  const requests = await Promise.all((pending ?? []).map(async (r) => {
    const { data: photos } = await admin.from('worker_portfolio').select('photo_path')
      .eq('worker_id', r.worker_id).eq('category_id', r.category_id)
    const { data: signed } = photos?.length
      ? await admin.storage.from('portfolio').createSignedUrls(photos.map((p) => p.photo_path), 3600)
      : { data: [] }
    return { ...r, urls: (signed ?? []).map((s) => s.signedUrl).filter(Boolean) as string[] }
  }))

  return (
    <Page>
      <h1 className="display text-4xl lg:text-5xl">Administration</h1>

      <div className="lg:mt-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-10">
      <section className="sheet mt-6">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="font-bold">Préparation au lancement</h2>
          <span className={`chip ${open ? 'bg-ok/10 text-ok' : 'bg-alert/10 text-alert'}`}>{open ? 'Réservations ouvertes' : 'Pré-lancement'}</span>
        </div>
        <p className="mt-1 text-sm text-mute">Se règle dans FAUCONDEV, rubrique Déploiement › Variables, puis redéploiement.</p>
        {([['Identité légale (bloque les paiements)', checklist.legal], ['Technique', checklist.technical], ['Facultatif', checklist.optional]] as const).map(([title, items]) => (
          <div key={title} className="mt-4">
            <p className="text-sm font-semibold">{title}</p>
            <ul className="mt-2 space-y-1.5 text-sm">
              {items.map((c) => (
                <li key={c.label} className="flex items-start gap-2">
                  <span aria-hidden className={c.ok ? 'text-ok' : c.required ? 'text-alert' : 'text-mute'}>{c.ok ? '✓' : '○'}</span>
                  <span>
                    <span className={c.ok ? '' : 'font-medium'}>{c.label}</span>
                    {!c.ok && <span className="block text-xs text-mute">{c.how}</span>}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <div>
      <section className="mt-6">
        <h2 className="text-xl font-bold">Compétences à examiner ({requests.length})</h2>
        {requests.length === 0 && <p className="mt-2 text-sm text-mute">Rien à examiner.</p>}
        <ul className="mt-3 space-y-3">
          {requests.map((r) => (
            <li key={`${r.worker_id}-${r.category_id}`} className="sheet">
              <p className="font-bold">{(r.users as unknown as { full_name: string | null })?.full_name ?? 'Intervenant'}</p>
              <p className="text-sm text-mute">{(r.categories as unknown as { name: string })?.name}</p>
              <div className="mt-3 grid grid-cols-3 gap-2">
                {r.urls.map((u) => (
                  <a key={u} href={u} target="_blank" rel="noreferrer">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={u} alt="Réalisation" className="aspect-square w-full rounded-[12px] object-cover" />
                  </a>
                ))}
              </div>
              <AdminDecision workerId={r.worker_id} categoryId={r.category_id} />
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-8">
        <h2 className="text-xl font-bold">Problèmes signalés ({disputes?.length ?? 0})</h2>
        {!disputes?.length && <p className="mt-2 text-sm text-mute">Aucun signalement à traiter.</p>}
        <ul className="mt-3 space-y-3">
          {(disputes ?? []).map((d) => {
            const t = [d.transactions].flat()[0] as { gross_amount: number; net_provider_payout: number } | undefined
            return (
              <li key={d.id} className="sheet">
                <p className="font-bold">{d.title}</p>
                {t && <p className="mt-1 text-sm text-mute">Payé par le client : {formatEuros(t.gross_amount)}. Dû à l’intervenant : {formatEuros(t.net_provider_payout)}.</p>}
                {d.dispute_reason && <p className="mt-3 whitespace-pre-line text-sm">{d.dispute_reason}</p>}
                <DisputeDecision missionId={d.id} />
              </li>
            )
          })}
        </ul>
      </section>

      <section className="mt-8 sheet">
        <h2 className="font-bold">Transactions</h2>
        <dl className="mt-3 space-y-1 text-sm">
          <div className="flex justify-between"><dt className="text-mute">Encaissé auprès des clients</dt><dd className="font-semibold">{formatEuros(totals.gross)}</dd></div>
          <div className="flex justify-between"><dt className="text-mute">Commission gagnée (frais client + commission, hors frais Stripe)</dt><dd className="font-semibold">{formatEuros(totals.margin)}</dd></div>
          <div className="flex justify-between"><dt className="text-mute">Gardé en attente d’accord</dt><dd className="font-semibold">{formatEuros(totals.held)}</dd></div>
          <div className="flex justify-between"><dt className="text-mute">Remboursé aux clients</dt><dd className="font-semibold">{formatEuros(totals.refunded)}</dd></div>
          <div className="flex justify-between"><dt className="text-mute">Paiements en échec</dt><dd className={totals.failed ? 'font-semibold text-alert' : 'font-semibold'}>{totals.failed}</dd></div>
        </dl>
        <a href="/api/admin/transactions-export" className="btn-dark mt-4">Exporter en CSV</a>
      </section>
      </div>
      </div>
    </Page>
  )
}
