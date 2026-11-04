import Link from 'next/link'
import { bookingsOpen } from '@/lib/launch'

/** Affiché tant que les réservations payantes ne sont pas ouvertes (identité légale incomplète). */
export default function PrelaunchBanner() {
  if (bookingsOpen()) return null
  return (
    <div className="bg-ink px-5 py-2.5 text-center text-sm text-white" role="status">
      Bricojour ouvre bientôt : les réservations ne sont pas encore ouvertes.{' '}
      <Link href="/handyman/dashboard" className="font-semibold text-hiviz underline underline-offset-4">Les intervenants peuvent déjà s’inscrire</Link>
    </div>
  )
}
