import Link from 'next/link'
import { notFound } from 'next/navigation'
import Page from '@/components/Page'
import StatusChip from '@/components/StatusChip'
import { createAdminClient } from '@/lib/supabase/admin'
import { currentAdmin } from '@/lib/moderation'
import { formatEuros } from '@/lib/money'
import AdminDecision from './AdminDecision'
import DisputeDecision from './DisputeDecision'
import ModerationButton from './ModerationButton'
import type { MissionStatus } from '@/lib/types'

export const metadata = { title: 'Pilotage' }

const TABS = [
  { id: 'comptes', label: 'Comptes' },
  { id: 'annonces', label: 'Annonces' },
  { id: 'sav', label: 'SAV' },
  { id: 'paiements', label: 'Paiements' },
  { id: 'journal', label: 'Journal' },
] as const
type Tab = (typeof TABS)[number]['id']

const ROLE = { client: 'Client', worker: 'Prestataire', admin: 'Administrateur' } as Record<string, string>
const ACTION: Record<string, string> = {
  block_user: 'Compte bloqué', unblock_user: 'Compte réactivé', block_mission: 'Annonce suspendue', unblock_mission: 'Annonce réactivée',
  remove_mission: 'Annonce supprimée', reply_support: 'Réponse au support', resolve_dispute: 'Litige tranché',
}
const day = (d: string | null) => (d ? new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/Paris' }) : '')
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const Empty = ({ children }: { children: React.ReactNode }) => <p className="sheet text-mute">{children}</p>

export default async function Pilotage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!(await currentAdmin())) notFound()
  const sp = await searchParams
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? ''
  const tab: Tab = TABS.find((t) => t.id === one(sp.vue))?.id ?? 'comptes'
  const q = one(sp.q).trim().slice(0, 80), filter = one(sp.filtre)
  const admin = createAdminClient()

  const [{ data: users }, auth, { data: missions }, { data: support }, { data: skills }, { data: tx }, { data: log }] = await Promise.all([
    admin.from('users').select('id, role, full_name, worker_status, kyc_status, rating_avg, rating_count, is_available, service_radius_km, blocked_at, blocked_reason, created_at').order('created_at', { ascending: false }).limit(1000),
    admin.auth.admin.listUsers({ page: 1, perPage: 1000 }),
    admin.from('missions').select('id, title, description, area_label, status, is_test, client_id, worker_id, created_at, blocked_at, blocked_reason, removed_at, removed_reason, dispute_reason, disputed_at, categories(name)').order('created_at', { ascending: false }).limit(1000),
    admin.from('support_requests').select('*').order('created_at', { ascending: false }).limit(100),
    admin.from('worker_categories').select('worker_id, category_id, categories(name)').eq('status', 'pending').order('created_at'),
    admin.from('transactions').select('mission_id, status, gross_amount, net_provider_payout, payout_amount, refund_amount, released_at, captured_at, transferred_at, failure_reason, is_test, created_at').order('created_at', { ascending: false }).limit(1000),
    admin.from('admin_actions').select('*').order('created_at', { ascending: false }).limit(100),
  ])
  const people = users ?? [], ads = missions ?? [], money = tx ?? []
  const emails = new Map((auth.data?.users ?? []).map((u) => [u.id, u.email ?? '']))
  const person = new Map(people.map((u) => [u.id, u]))
  const txOf = new Map(money.map((t) => [t.mission_id, t]))
  const nameOf = (id: string | null) => (id ? person.get(id)?.full_name || emails.get(id) || 'Compte supprimé' : 'Aucun')
  const match = (...parts: (string | null | undefined)[]) => !q || plain(parts.filter(Boolean).join(' ')).includes(plain(q))

  const disputes = ads.filter((m) => m.status === 'disputed')
  const openSupport = (support ?? []).filter((s) => s.status === 'open')
  const failed = money.filter((t) => t.status === 'failed' && !t.is_test)
  const todo: Partial<Record<Tab, number>> = { comptes: skills?.length ?? 0, sav: disputes.length + openSupport.length, paiements: failed.length }

  const photosOf = new Map<string, string[]>()
  if (tab === 'comptes') await Promise.all((skills ?? []).map(async (s) => {
    const { data: photos } = await admin.from('worker_portfolio').select('photo_path').eq('worker_id', s.worker_id).eq('category_id', s.category_id)
    const { data: signed } = photos?.length ? await admin.storage.from('portfolio').createSignedUrls(photos.map((p) => p.photo_path), 3600) : { data: [] }
    photosOf.set(`${s.worker_id}-${s.category_id}`, (signed ?? []).map((x) => x.signedUrl).filter(Boolean) as string[])
  }))

  const real = money.filter((t) => !t.is_test)
  const sum = (f: (t: (typeof real)[number]) => number) => real.reduce((s, t) => s + f(t), 0)
  const shownUsers = people.filter((u) => match(u.full_name, emails.get(u.id)) && (
    filter === 'clients' ? u.role === 'client' : filter === 'prestataires' ? u.role === 'worker' : filter === 'bloques' ? u.blocked_at || u.worker_status === 'suspended' : true))
  const live = ['searching', 'matched', 'in_progress', 'awaiting_validation', 'disputed']
  const shownAds = ads.filter((m) => match(m.title, m.area_label, nameOf(m.client_id), nameOf(m.worker_id), emails.get(m.client_id)) && (
    filter === 'suspendues' ? m.blocked_at && m.status === 'searching' : filter === 'terminees' ? !live.includes(m.status) : filter === 'toutes' ? true : live.includes(m.status)))

  const filters: Partial<Record<Tab, [string, string][]>> = {
    comptes: [['', 'Tous'], ['clients', 'Clients'], ['prestataires', 'Prestataires'], ['bloques', 'Bloqués']],
    annonces: [['', 'En cours'], ['suspendues', 'Suspendues'], ['terminees', 'Terminées'], ['toutes', 'Toutes']],
  }
  const link = (vue: string, f = '') => `/admin?vue=${vue}${f ? `&filtre=${f}` : ''}${q && vue === tab ? `&q=${encodeURIComponent(q)}` : ''}`

  return (
    <Page>
      <h1 className="display text-4xl lg:text-5xl">Pilotage</h1>
      <nav aria-label="Rubriques" className="mt-6 flex flex-wrap gap-2">
        {TABS.map((t) => (
          <Link key={t.id} href={link(t.id)} aria-current={t.id === tab ? 'page' : undefined}
            className={`inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full px-4 font-semibold sm:px-5 ${t.id === tab ? 'bg-hiviz text-night' : 'border border-line text-mute hover:text-ink'}`}>
            {t.label}{!!todo[t.id] && <span className={`grid h-6 min-w-6 place-items-center rounded-full px-1.5 text-xs ${t.id === tab ? 'bg-night text-ink' : 'bg-alert text-night'}`} aria-label={`${todo[t.id]} à traiter`}>{todo[t.id]}</span>}
          </Link>
        ))}
      </nav>

      {filters[tab] && (
        <div className="mt-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-x-5">
            {filters[tab]!.map(([id, label]) => <Link key={id} href={link(tab, id)} aria-current={filter === id ? 'true' : undefined} className={`inline-flex min-h-11 items-center text-sm font-semibold ${filter === id ? 'text-hiviz underline underline-offset-8' : 'text-mute hover:text-ink'}`}>{label}</Link>)}
          </div>
          <form className="flex gap-2 lg:w-96" role="search">
            <input type="hidden" name="vue" value={tab} />{filter && <input type="hidden" name="filtre" value={filter} />}
            <input name="q" defaultValue={q} className="field" placeholder={tab === 'comptes' ? 'Nom ou e-mail' : 'Titre, ville ou personne'} aria-label="Rechercher" maxLength={80} />
            <button className="btn-small shrink-0 bg-raised">Chercher</button>
          </form>
        </div>
      )}

      <div className="mt-6">
        {tab === 'comptes' && (
          <>
            {!!skills?.length && !filter && !q && (
              <section className="mb-9">
                <h2 className="text-xl font-bold">Compétences à examiner</h2>
                <ul className="mt-3 grid gap-3 lg:grid-cols-2">
                  {skills.map((s) => (
                    <li key={`${s.worker_id}-${s.category_id}`} className="sheet">
                      <p className="font-bold">{nameOf(s.worker_id)}</p>
                      <p className="text-sm text-mute">{(s.categories as unknown as { name: string } | null)?.name}</p>
                      <div className="mt-3 grid grid-cols-3 gap-2">
                        {(photosOf.get(`${s.worker_id}-${s.category_id}`) ?? []).map((u) => (
                          <a key={u} href={u} target="_blank" rel="noreferrer">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={u} alt="Réalisation" className="aspect-square w-full rounded-[12px] object-cover" />
                          </a>
                        ))}
                      </div>
                      <AdminDecision workerId={s.worker_id} categoryId={s.category_id} />
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {!shownUsers.length && <Empty>Aucun compte ne correspond.</Empty>}
            <ul className="space-y-3">
              {shownUsers.map((u) => {
                const mine = ads.filter((m) => m.client_id === u.id || m.worker_id === u.id)
                const off = !!u.blocked_at || u.worker_status === 'suspended'
                return (
                  <li key={u.id} className="sheet lg:flex lg:items-start lg:justify-between lg:gap-8">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 font-bold">{u.full_name || 'Sans nom'}
                        <span className="chip bg-raised text-mute">{ROLE[u.role]}</span>
                        {off && <span className="chip bg-alert/10 text-alert">{u.blocked_at ? 'Bloqué' : 'Suspendu (note)'}</span>}
                      </p>
                      <p className="mt-1 break-all text-sm text-mute">{emails.get(u.id)}</p>
                      <p className="mt-1 text-sm text-mute">
                        Inscrit le {day(u.created_at)}, {mine.length} intervention{mine.length > 1 ? 's' : ''}
                        {u.role === 'worker' && `, identité ${u.kyc_status === 'verified' ? 'vérifiée' : 'non vérifiée'}, rayon ${u.service_radius_km} km${u.rating_count ? `, note ${Number(u.rating_avg).toFixed(1).replace('.', ',')}/5` : ''}`}
                      </p>
                      {u.blocked_reason && <p className="mt-2 text-sm">Raison : {u.blocked_reason}</p>}
                    </div>
                    {u.role !== 'admin' && (
                      <div className="mt-4 shrink-0 lg:mt-0 lg:max-w-md">
                        {off ? <ModerationButton action="unblock_user" id={u.id} label="Réactiver" />
                          : <ModerationButton action="block_user" id={u.id} label="Bloquer" danger ask="Raison du blocage" warning="La personne est déconnectée et ses annonces ouvertes sont suspendues." />}
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          </>
        )}

        {tab === 'annonces' && (
          <>
            {!shownAds.length && <Empty>Aucune annonce ne correspond.</Empty>}
            <ul className="space-y-3">
              {shownAds.map((m) => {
                const t = txOf.get(m.id)
                return (
                  <li key={m.id} className="sheet">
                    <div className="flex items-start justify-between gap-3">
                      <p className="font-bold">{m.title}{m.is_test && <span className="chip ml-2 bg-plaster/10 text-plaster">Test</span>}</p>
                      {m.blocked_at && m.status === 'searching' ? <span className="chip shrink-0 bg-alert/10 text-alert">Suspendue</span> : <StatusChip status={m.status as MissionStatus} />}
                    </div>
                    <p className="mt-1 text-sm text-mute">{(m.categories as unknown as { name: string } | null)?.name}, {m.area_label}, publiée le {day(m.created_at)}</p>
                    <p className="mt-1 text-sm">Client : {nameOf(m.client_id)}. Prestataire : {nameOf(m.worker_id)}.{t && ` Devis accepté : ${formatEuros(t.gross_amount)}.`}</p>
                    {m.description && <p className="mt-2 whitespace-pre-line text-sm text-mute">{m.description}</p>}
                    {(m.removed_reason || m.blocked_reason) && <p className="mt-2 text-sm">Raison : {m.removed_reason ?? m.blocked_reason}</p>}
                    {live.includes(m.status) && (
                      <div className="mt-4 flex flex-wrap gap-2">
                        {m.status === 'searching' && (m.blocked_at
                          ? <ModerationButton action="unblock_mission" id={m.id} label="Réactiver" />
                          : <ModerationButton action="block_mission" id={m.id} label="Suspendre" ask="Raison de la suspension" />)}
                        <ModerationButton action="remove_mission" id={m.id} label="Supprimer" danger ask="Raison de la suppression"
                          warning={t ? 'Un devis est accepté : le client ne paiera rien et le prestataire ne sera pas payé. C’est définitif.' : 'La suppression est définitive.'} />
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          </>
        )}

        {tab === 'sav' && (
          <div className="grid gap-10 lg:grid-cols-2 lg:items-start">
            <section>
              <h2 className="text-xl font-bold">Problèmes signalés ({disputes.length})</h2>
              <div className="mt-3 space-y-3">
                {!disputes.length && <Empty>Aucun signalement à traiter.</Empty>}
                {disputes.map((d) => {
                  const t = txOf.get(d.id)
                  return (
                    <article key={d.id} className="sheet">
                      <p className="font-bold">{d.title}{d.is_test && ' (test)'}</p>
                      <p className="mt-1 break-words text-sm text-mute">Client : {nameOf(d.client_id)}, {emails.get(d.client_id)}. Prestataire : {nameOf(d.worker_id)}, {emails.get(d.worker_id ?? '')}.</p>
                      {t && <p className="mt-1 text-sm text-mute">Devis : {formatEuros(t.gross_amount)}, {t.captured_at ? 'débités et gardés' : 'réservés, non débités'}. Pour le prestataire : {formatEuros(t.net_provider_payout)}.</p>}
                      {d.dispute_reason && <p className="mt-3 whitespace-pre-line text-sm">« {d.dispute_reason} »</p>}
                      <DisputeDecision missionId={d.id} />
                    </article>
                  )
                })}
              </div>
            </section>
            <section>
              <h2 className="text-xl font-bold">Messages ({openSupport.length})</h2>
              <div className="mt-3 space-y-3">
                {!openSupport.length && <Empty>Aucun message en attente.</Empty>}
                {openSupport.map((s) => (
                  <article key={s.id} className="sheet">
                    <p className="font-bold">{s.subject}</p>
                    <p className="mt-1 break-all text-sm text-mute">{s.email}, le {day(s.created_at)}{s.user_id ? '' : ', sans compte connecté'}</p>
                    <p className="mt-3 whitespace-pre-line break-words text-sm">{s.message}</p>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <ModerationButton action="reply_support" id={s.id} label="Répondre" ask="Votre réponse" />
                      <ModerationButton action="close_support" id={s.id} label="Classer" warning="Classer sans envoyer de réponse ?" />
                    </div>
                  </article>
                ))}
              </div>
            </section>
          </div>
        )}

        {tab === 'paiements' && (
          <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
            <section className="sheet">
              <h2 className="text-lg font-bold">Total</h2>
              <dl className="mt-3 divide-y divide-line">
                {([
                  ['Garanti sur les cartes, pas encore débité', sum((t) => (!t.captured_at && !t.released_at ? t.gross_amount : 0))],
                  ['Payé par les clients', sum((t) => (t.captured_at ? t.gross_amount - t.refund_amount : 0))],
                  ['Versé aux prestataires', sum((t) => (t.transferred_at ? t.payout_amount ?? t.net_provider_payout : 0))],
                  ['Commission Fabrico, avant frais Stripe', sum((t) => (t.captured_at && t.released_at ? t.gross_amount - t.refund_amount - (t.payout_amount ?? t.net_provider_payout) : 0))],
                ] as [string, number][]).map(([label, v]) => <div key={label} className="flex items-center justify-between gap-4 py-3"><dt className="text-sm text-mute">{label}</dt><dd className="display shrink-0 text-xl tabular-nums">{formatEuros(v)}</dd></div>)}
              </dl>
              <a href="/api/admin/transactions-export" className="btn-dark mt-4">Exporter en CSV</a>
            </section>
            <section>
              <h2 className="text-lg font-bold">Paiements en échec ({failed.length})</h2>
              <div className="mt-3 space-y-3">
                {!failed.length && <Empty>Tout est passé.</Empty>}
                {failed.map((t) => <article key={t.mission_id} className="sheet text-sm"><p className="font-bold">{ads.find((m) => m.id === t.mission_id)?.title ?? 'Intervention'}, {formatEuros(t.gross_amount)}</p><p className="mt-1 break-words text-mute">{t.failure_reason}</p><p className="mt-1 text-mute">Nouvel essai automatique toutes les 5 minutes.</p></article>)}
              </div>
            </section>
          </div>
        )}

        {tab === 'journal' && (!log?.length ? <Empty>Vos décisions apparaîtront ici.</Empty> : (
          <ul className="divide-y divide-line border-y border-line">
            {log.map((l) => (
              <li key={l.id} className="py-4 text-sm lg:grid lg:grid-cols-[9rem_12rem_1fr] lg:gap-6">
                <p className="text-mute">{day(l.created_at)}</p>
                <p className="font-semibold">{ACTION[l.action] ?? l.action}</p>
                <p className="text-mute"><span className="text-ink">{l.mission_id ? ads.find((m) => m.id === l.mission_id)?.title ?? 'Annonce' : l.user_id ? nameOf(l.user_id) : ''}</span>{l.reason && ` : ${l.reason}`}{l.email_sent === false && <strong className="text-alert"> E-mail non envoyé.</strong>}</p>
              </li>
            ))}
          </ul>
        ))}
      </div>
    </Page>
  )
}
