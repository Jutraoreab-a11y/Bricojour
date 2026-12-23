import Link from 'next/link'
import { bookingsOpen } from '@/lib/launch'

/** Affiché tant que les réservations payantes ne sont pas ouvertes (identité légale incomplète). */
export default function PrelaunchBanner() {
  if (bookingsOpen()) return null
  return (
    <div className="border-b border-line bg-raised px-5 py-2.5 text-center text-sm" role="status">
      Ouverture bientôt : aucune réservation payante pour le moment.{' '}
      <Link href="/auth/signup?role=worker" className="font-semibold text-hiviz underline underline-offset-4">Intervenants, inscrivez-vous déjà</Link>
    </div>
  )
}
