import { NextResponse } from 'next/server'
import { publicOrigin } from '@/lib/http'
import { createClient } from '@/lib/supabase/server'

export async function POST(request: Request) {
  const supabase = await createClient()
  await supabase.auth.signOut()
  return NextResponse.redirect(`${publicOrigin(request)}/`, { status: 303 })
}
