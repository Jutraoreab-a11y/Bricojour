import { APP_NAME } from '@/lib/config'

/**
 * Monogramme Fabrico : un « f » jaune chantier sur tuile bleu nuit,
 * posé sur un ruban gradué. Même dessin que public/icons/logo.svg.
 */
export function LogoMark({ size = 32, className = '' }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" className={className}>
      <defs>
        <clipPath id="fabrico-tile">
          <rect width="48" height="48" rx="12" />
        </clipPath>
      </defs>
      <g clipPath="url(#fabrico-tile)">
        <rect width="48" height="48" fill="#1D2733" />
        <rect y="39" width="48" height="9" fill="#F5C400" />
        <g stroke="#1D2733" strokeWidth="1.6">
          <line x1="6" y1="39" x2="6" y2="42" />
          <line x1="12" y1="39" x2="12" y2="42" />
          <line x1="18" y1="39" x2="18" y2="42" />
          <line x1="24" y1="39" x2="24" y2="44.5" />
          <line x1="30" y1="39" x2="30" y2="42" />
          <line x1="36" y1="39" x2="36" y2="42" />
          <line x1="42" y1="39" x2="42" y2="42" />
        </g>
      </g>
      <path d="M21 34 V16.5 a6.5 6.5 0 0 1 6.5 -6.5 H31" fill="none" stroke="#F5C400" strokeWidth="6.2" strokeLinecap="round" />
      <line x1="14" y1="21.5" x2="29" y2="21.5" stroke="#F5C400" strokeWidth="5.6" strokeLinecap="round" />
    </svg>
  )
}

/** Logo complet : monogramme + nom. `size` = hauteur du monogramme en pixels. */
export default function Logo({ size = 30, textClassName = 'text-xl' }: { size?: number; textClassName?: string }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark size={size} />
      <span className={`display whitespace-nowrap ${textClassName}`}>{APP_NAME}</span>
    </span>
  )
}
