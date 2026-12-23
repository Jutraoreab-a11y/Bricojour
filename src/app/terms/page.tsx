import Page from '@/components/Page'
import LegalDocView from '@/components/LegalDocView'

export const metadata = { title: 'Conditions générales' }

export default function LegalPage() {
  return (
    <Page text>
      <LegalDocView doc="conditions" />
    </Page>
  )
}
