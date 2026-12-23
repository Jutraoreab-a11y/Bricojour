'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { isCurrent, navFor, type NavItem } from './nav'

const PATHS: Record<NavItem['icon'], React.ReactNode> = {
  home: <><path d="M4 11l8-7 8 7" /><path d="M6 9.5V20h12V9.5" /></>,
  plus: <><circle cx="12" cy="12" r="8.5" /><path d="M12 8v8M8 12h8" /></>,
  tool: <><path d="M14.5 6.5a4 4 0 0 0-5 5L4 17l3 3 5.500-5.500a4 4 0 0 0 5-5L15 12l-3-3z" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4.500 20c.8-3.800 3.800-6 7.500-6s6.700 2.200 7.500 6" /></>,
  gauge: <><path d="M4 18a8.500 8.500 0 1 1 16 0" /><path d="M12 14l4-5" /></>,
}

export default function BottomNav({ role }: { role: string }) {
  const path = usePathname()
  const items = navFor(role)
  return (
    <nav aria-label="Mon espace" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
      <ul className="mx-auto flex max-w-md px-2">
        {items.map((i) => {
          const on = isCurrent(i.href, path)
          return (
            <li key={i.href} className="flex-1">
              <Link href={i.href} aria-current={on ? 'page' : undefined}
                className={`flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-semibold ${on ? 'text-hiviz' : 'text-mute'}`}>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{PATHS[i.icon]}</svg>
                {i.label}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
