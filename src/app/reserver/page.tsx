import { redirect } from 'next/navigation'
import { getOptionalViewer } from '@/lib/supabase/server'
import Page from '@/components/Page'
import BookingFlow from './BookingFlow'
import { getCategories } from '@/lib/catalog'
import { bookingsOpen, insuranceActive } from '@/lib/launch'
import { getLoyaltyBalance } from '@/lib/loyalty'
import { promoEnabled } from '@/lib/promo'

export const metadata = { title: 'Réserver' }

export default async function Reserver({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if ((await getOptionalViewer()).role === 'admin') redirect('/admin') // ce compte ne fait que piloter
  const sp = await searchParams
  const [categories, loyaltyPoints] = await Promise.all([getCategories(), getLoyaltyBalance()])
  return (
    <Page>
      <BookingFlow categories={categories} initialSlug={sp.c} initialHours={Number(sp.h) || undefined} resume={sp.reprise === '1'} insured={insuranceActive()} open={bookingsOpen()} loyaltyPoints={loyaltyPoints} promoEnabled={promoEnabled()} />
    </Page>
  )
}
