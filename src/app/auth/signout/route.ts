import { NextResponse } from 'next/server'
import { publicOrigin } from '@/lib/http'
import { createClient } from '@/lib/supabase/server'

export async function POST(request: Request) {
  const supabase = await createClient()
  // Cet appareil seulement : « Fermer mes autres appareils » existe à part, dans le compte.
  await supabase.auth.signOut({ scope: 'local' })
  return NextResponse.redirect(`${publicOrigin(request)}/`, { status: 303 })
}
