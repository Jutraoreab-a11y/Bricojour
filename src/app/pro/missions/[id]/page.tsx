import { notFound } from 'next/navigation'
import Page from '@/components/Page'
import AutoRefresh from '@/components/AutoRefresh'
import { getSessionUser } from '@/lib/supabase/server'
import type { Expense, Mission, ProviderPayment, ProviderQuote } from '@/lib/types'
import WorkerMission from './WorkerMission'

export default async function ProMission({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { supabase, user } = await getSessionUser()
  const { data: mission } = await supabase.from('missions').select('*, categories(name, max_hours)').eq('id', id).maybeSingle()
  if (!mission || mission.worker_id !== user!.id) notFound()

  const [{ data: client }, { data: chat }, { data: review }, { data: expenses }, { data: quotes }, { data: payment }] = await Promise.all([
    supabase.from('public_profiles').select('full_name').eq('id', mission.client_id).maybeSingle(),
    supabase.from('chats').select('closes_at').eq('mission_id', id).maybeSingle(),
    supabase.from('reviews').select('id').eq('mission_id', id).eq('reviewer_id', user!.id).maybeSingle(),
    supabase.from('expenses_materials').select('*').eq('mission_id', id).order('created_at'),
    supabase.from('provider_quotes').select('*').eq('mission_id', id).order('created_at'),
    supabase.from('provider_transactions').select('mission_id, status, payout_amount, captured_at, released_at, transferred_at, is_test').eq('mission_id', id).maybeSingle(),
  ])

  return (
    <Page>
      <AutoRefresh />
      <WorkerMission
        mission={mission as Mission}
        clientName={client?.full_name ?? 'Client'}
        chatOpen={!!chat && (!chat.closes_at || new Date(chat.closes_at) > new Date())}
        hasReviewed={!!review}
        expenses={(expenses ?? []) as Expense[]}
        quotes={(quotes ?? []) as ProviderQuote[]}
        payment={payment as ProviderPayment | null}
        userId={user!.id}
      />
    </Page>
  )
}
