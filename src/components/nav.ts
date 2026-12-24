/** Navigation de l'espace connecté : la même sur ordinateur (en haut) et sur téléphone (en bas). */
export type NavItem = { href: string; label: string; icon: 'home' | 'plus' | 'tool' | 'user' | 'gauge' }

export const navFor = (role: string): NavItem[] =>
  role === 'worker'
    ? [
        { href: '/handyman/dashboard', label: 'Missions', icon: 'home' },
        { href: '/pro/inscription', label: 'Mon profil', icon: 'tool' },
        { href: '/compte', label: 'Compte', icon: 'user' },
      ]
    : role === 'admin'
      ? [
          { href: '/admin', label: 'Admin', icon: 'gauge' },
          { href: '/client/dashboard', label: 'Mes demandes', icon: 'home' },
          { href: '/reserver', label: 'Réserver', icon: 'plus' },
          { href: '/compte', label: 'Compte', icon: 'user' },
        ]
      : [
          { href: '/client/dashboard', label: 'Mes demandes', icon: 'home' },
          { href: '/reserver', label: 'Réserver', icon: 'plus' },
          { href: '/compte', label: 'Compte', icon: 'user' },
        ]

/** Les pages de détail gardent l'onglet de leur liste allumé. */
export const isCurrent = (href: string, path: string) =>
  path === href
  || (href === '/client/dashboard' && path.startsWith('/missions'))
  || (href === '/handyman/dashboard' && (path === '/pro' || path.startsWith('/pro/missions')))
