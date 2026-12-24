import { notFound } from 'next/navigation'
import Page from '@/components/Page'
import AutoRefresh from '@/components/AutoRefresh'
import { getSessionUser } from '@/lib/supabase/server'
import { syncHold } from '@/lib/payments'
import { logError } from '@/lib/http'
import type { ClientPayment, ClientQuote, Expense, Mission, PublicProfile } from '@/lib/types'
import ClientMission from './ClientMission'
import { getCompany } from '@/lib/launch'

export default async function MissionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { supabase, user } = await getSessionUser()
  const read = () => supabase.from('missions').select('*, categories(name, max_hours)').eq('id', id).maybeSingle()
  let { data: mission } = await read()
  if (!mission || mission.client_id !== user!.id) notFound()
  if (mission.status === 'pending_payment') {
    // L'avis de Stripe peut tarder : on vérifie la carte nous-mêmes.
    await syncHold(id).catch((e) => logError(`carte ${id}`, e))
    mission = (await read()).data ?? mission
  }

  const [{ data: worker }, { data: chat }, { data: expenses }, { data: quotes }, { data: code }, { data: earned }, { data: payment }] = await Promise.all([
    mission.worker_id
      ? supabase.from('public_profiles').select('*').eq('id', mission.worker_id).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase.from('chats').select('id, closes_at').eq('mission_id', id).maybeSingle(),
    supabase.from('expenses_materials').select('*').eq('mission_id', id).order('created_at'),
    supabase.from('client_quotes').select('*').eq('mission_id', id).order('created_at'),
    supabase.from('mission_codes').select('code').eq('mission_id', id).maybeSingle(),
    supabase.from('loyalty_ledger').select('points').eq('mission_id', id).eq('reason', 'earned').maybeSingle(),
    supabase.from('client_transactions').select('status, gross_amount, captured_at, released_at, refund_amount, refunded_at').eq('mission_id', id).maybeSingle(),
  ])

  return (
    <Page>
      <AutoRefresh />
      <ClientMission
        mission={mission as Mission}
        worker={worker as PublicProfile | null}
        chat={chat as { id: string; closes_at: string | null } | null}
        expenses={(expenses ?? []) as Expense[]}
        quotes={(quotes ?? []) as ClientQuote[]}
        code={(code?.code as string | undefined) ?? null}
        payment={payment as ClientPayment | null}
        supportEmail={getCompany().email || undefined}
        pointsEarned={earned?.points ?? 0}
      />
    </Page>
  )
}
