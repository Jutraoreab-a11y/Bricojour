import Page from '@/components/Page'
import { getSessionUser, supabaseConfigured } from '@/lib/supabase/server'
import ContactForm from './ContactForm'

export const metadata = { title: 'Aide et contact' }
export const dynamic = 'force-dynamic'

export default async function Aide() {
  const user = supabaseConfigured() ? (await getSessionUser().catch(() => null))?.user : null
  return (
    <Page>
      <div className="mx-auto max-w-2xl">
        <h1 className="display text-4xl lg:text-5xl">Aide et contact</h1>
        <p className="mt-3 text-mute">Une question, un problème, une décision à contester : écrivez-nous. La réponse arrive par e-mail.</p>
        <ContactForm email={user?.email ?? null} />
      </div>
    </Page>
  )
}
