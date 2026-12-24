import Link from 'next/link'
import { redirect } from 'next/navigation'
import Page from '@/components/Page'
import StatusChip from '@/components/StatusChip'
import LoyaltyCard from '@/components/LoyaltyCard'
import { getOptionalViewer, getSessionUser } from '@/lib/supabase/server'
import type { Mission } from '@/lib/types'

export const metadata = { title: 'Mes demandes' }

export default async function Missions() {
  const { supabase, user } = await getSessionUser()
  if ((await getOptionalViewer()).role === 'admin') redirect('/admin')
  const { data } = await supabase
    .from('missions')
    .select('id, title, status, created_at, categories(name)')
    .eq('client_id', user!.id)
    .order('created_at', { ascending: false })
  const missions = (data ?? []) as unknown as Mission[]
  const [{ data: points }, { name }] = await Promise.all([supabase.rpc('loyalty_balance'), getOptionalViewer()])
  const first = name?.trim().split(' ')[0]

  return (
    <Page>
      <h1 className="display text-4xl lg:text-5xl">Bonjour{first ? ` ${first}` : ''}</h1>
      <div className="mt-6 lg:mt-9 lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start lg:gap-10">
      <div className="lg:order-2 lg:sticky lg:top-28">
      <Link href="/reserver" className="group flex items-center justify-between gap-4 rounded-[24px] bg-hiviz p-6 text-night transition-colors hover:bg-[#FFD633]">
        <span><span className="display block text-2xl">Quelque chose à réparer ?</span><span className="mt-1 block">Décrivez-le, un intervenant proche peut passer aujourd’hui.</span></span>
        <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0 transition-transform group-hover:translate-x-1"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
      </Link>
      <div className="mt-4 hidden lg:block"><LoyaltyCard points={Number(points ?? 0)} /></div>
      </div>
      <section>
      <h2 className="mt-9 text-xl font-bold lg:mt-0">Mes demandes</h2>
      {missions.length === 0 ? (
        <p className="sheet mt-3 text-mute lg:p-8">Aucune demande pour l’instant. Vous suivrez ici chaque intervention, de la recherche au versement.</p>
      ) : (
        <ul className="mt-3 grid gap-3 xl:grid-cols-2">
          {missions.map((m) => (
            <li key={m.id}>
              <Link href={`/missions/${m.id}`} className="sheet block !p-4 transition-colors hover:border-mute">
                <div className="flex items-start justify-between gap-3">
                  <p className="font-semibold">{m.title}</p>
                  <StatusChip status={m.status} />
                </div>
                <p className="mt-1 text-sm text-mute">
                  {m.categories?.name}, {new Date(m.created_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-4 lg:hidden"><LoyaltyCard points={Number(points ?? 0)} /></div>
      </section>
      </div>
    </Page>
  )
}
