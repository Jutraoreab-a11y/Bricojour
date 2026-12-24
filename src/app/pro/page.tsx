import Link from 'next/link'
import { redirect } from 'next/navigation'
import Page from '@/components/Page'
import StatusChip from '@/components/StatusChip'
import Stars from '@/components/Stars'
import { getSessionUser } from '@/lib/supabase/server'
import { formatEuros } from '@/lib/money'
import type { Mission, ProviderPayment } from '@/lib/types'
import ProDashboard, { type Offer } from './ProDashboard'

export const metadata = { title: 'Espace pro' }

export default async function Pro() {
  const { supabase, user } = await getSessionUser()
  const { data: me } = await supabase.from('users').select('*').eq('id', user!.id).single()
  if (me?.role === 'admin') redirect('/admin')
  if (me?.role !== 'worker') redirect('/client/dashboard')

  const ready = me.worker_status === 'active' && me.kyc_status === 'verified'
  const [{ data: offers }, { data: active }, { data: done }, { data: payments }, { data: skills }] = await Promise.all([
    supabase.rpc('my_offers'), // adresse exacte masquée tant que la mission n'est pas acceptée
    supabase.from('missions').select('id, title, status, categories(name)')
      .eq('worker_id', user!.id).in('status', ['matched', 'in_progress', 'awaiting_validation', 'disputed'])
      .order('matched_at', { ascending: false }),
    supabase.from('missions').select('id, title, status, is_test, validated_at, categories(name)')
      .eq('worker_id', user!.id).eq('status', 'completed').order('validated_at', { ascending: false }).limit(10),
    supabase.from('provider_transactions').select('mission_id, status, payout_amount, captured_at, released_at, transferred_at, is_test'),
    supabase.from('worker_categories').select('status').eq('worker_id', user!.id),
  ])

  const liveOffers = (offers ?? []) as Offer[]
  const all = (payments ?? []) as ProviderPayment[]
  const money = all.filter((p) => !p.is_test) // une mission test ne rapporte rien
  const sum = (keep: (p: ProviderPayment) => boolean) => money.filter(keep).reduce((s, p) => s + p.payout_amount, 0)
  const payoutOf = new Map(all.map((p) => [p.mission_id, p.payout_amount]))
  const wallet = [
    { label: 'En attente du client', hint: 'Garanti sur sa carte', value: sum((p) => !p.released_at) },
    { label: 'Versement en cours', hint: 'Accord donné', value: sum((p) => !!p.released_at && !p.transferred_at) },
    { label: 'Déjà versé', hint: 'Commission déduite', value: sum((p) => !!p.transferred_at) },
  ]
  const walletCard = (
    <section className="sheet mt-8">
      <h2 className="text-xl font-bold">Porte-monnaie</h2>
      <dl className="mt-3 divide-y divide-line">
        {wallet.map((w) => (
          <div key={w.label} className="flex items-center justify-between gap-3 py-3">
            <dt><span className="block font-semibold">{w.label}</span><span className="text-sm text-mute">{w.hint}</span></dt>
            <dd className="display text-xl tabular-nums">{formatEuros(w.value)}</dd>
          </div>
        ))}
      </dl>
    </section>
  )

  const activeList = (active ?? []).length > 0 && (
        <section className="mt-8">
          <h2 className="text-xl font-bold">En cours</h2>
          <ul className="mt-3 space-y-2">
            {((active ?? []) as unknown as Mission[]).map((m) => (
              <li key={m.id}>
                <Link href={`/pro/missions/${m.id}`} className="sheet flex items-center justify-between gap-3 !p-4">
                  <div><p className="font-semibold">{m.title}</p><p className="text-sm text-mute">{m.categories?.name}</p></div>
                  <StatusChip status={m.status} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )
  const doneList = (
        <section className="mt-8">
        <h2 className="text-xl font-bold">Dernières missions</h2>
        {(done ?? []).length === 0
          ? <p className="mt-2 text-sm text-mute">Vos missions terminées apparaîtront ici.</p>
          : (
            <ul className="mt-3 divide-y divide-line border-y border-line">
              {((done ?? []) as unknown as Mission[]).map((m) => (
                <li key={m.id}>
                  <Link href={`/pro/missions/${m.id}`} className="flex justify-between gap-3 py-3 text-sm">
                    <span>{m.title}</span><span className="shrink-0 font-semibold">{m.is_test ? 'Test' : formatEuros(payoutOf.get(m.id) ?? 0)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
      </section>
  )

  return (
    <Page>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="display text-4xl lg:text-5xl">Bonjour {me.full_name?.split(' ')[0] ?? ''}</h1>
          <div className="mt-1"><Stars value={Number(me.rating_avg)} count={me.rating_count} /></div>
        </div>
      </div>

      {me.worker_status === 'suspended' && (
        <p className="error mt-5">Votre compte est suspendu : votre note moyenne est passée sous 4/5. <Link href="/aide" className="underline">Écrivez-nous</Link> pour en discuter.</p>
      )}
      {!ready && me.worker_status !== 'suspended' && (
        <div className="sheet mt-5">
          <p className="font-semibold">Terminez votre inscription pour recevoir des missions.</p>
          <p className="mt-1 text-sm text-mute">Vérification d’identité, coordonnées bancaires et photos de vos réalisations.</p>
          <Link href="/pro/inscription" className="btn-primary mt-4 sm:w-auto sm:px-8">Continuer l’inscription</Link>
        </div>
      )}

      {ready ? (
        <ProDashboard
          available={me.is_available}
          address={me.base_location ? me.base_address ?? 'Position enregistrée' : null}
          skills={(skills ?? []).some((s) => s.status === 'approved') ? 'approved' : (skills ?? []).some((s) => s.status === 'pending') ? 'pending' : 'none'}
          radiusKm={me.service_radius_km}
          offers={liveOffers}
          side={<>{walletCard}{doneList}</>}
        >{activeList}</ProDashboard>
      ) : <>{activeList}{walletCard}{doneList}</>}
    </Page>
  )
}
