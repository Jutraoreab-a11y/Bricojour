import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { publicOrigin, safePath } from '@/lib/http'

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const origin = publicOrigin(request)
  const code = searchParams.get('code')
  const next = safePath(searchParams.get('next'), '/espace')
  if (code) {
    const supabase = await createClient()
    const { data, error } = await supabase.auth.exchangeCodeForSession(code)
    // Google ne transmet pas le choix « intervenant » : on l'applique, seulement à un compte qui vient d'être créé.
    if (!error && data.user && searchParams.get('role') === 'worker'
      && Date.now() - new Date(data.user.created_at).getTime() < 5 * 60_000) {
      await createAdminClient().from('users').update({ role: 'worker', worker_status: 'onboarding' })
        .eq('id', data.user.id).eq('role', 'client')
    }
    if (!error) return NextResponse.redirect(`${origin}${next}`)
  }
  return NextResponse.redirect(`${origin}/auth/login?erreur=lien`)
}
