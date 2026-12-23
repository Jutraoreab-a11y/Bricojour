'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { isCurrent, navFor } from './nav'

export default function TopNav({ role }: { role: string }) {
  const path = usePathname()
  return (
    <nav aria-label="Mon espace" className="hidden items-center gap-1 text-sm font-semibold md:flex">
      {navFor(role).map((i) => {
        const on = isCurrent(i.href, path)
        return (
          <Link key={i.href} href={i.href} aria-current={on ? 'page' : undefined}
            className={`inline-flex min-h-11 items-center rounded-full px-4 ${on ? 'bg-raised text-hiviz' : 'text-mute hover:text-ink'}`}>{i.label}</Link>
        )
      })}
    </nav>
  )
}
