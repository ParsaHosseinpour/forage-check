/**
 * Forage Check brand mark — matches Forage's warm tomato mark paired with a
 * spinach-green check badge and Young Serif wordmark.
 */
export function BrandIcon({ size = 28 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="64" height="64" rx="14" fill="#FFD23F" />
      <g
        transform="translate(5 5) scale(0.78)"
        fill="none"
        stroke="#2B2118"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path
          d="M32 18 C14 14 5 30 10 42 C15 55 49 55 54 42 C59 30 50 14 32 18Z"
          fill="#D8321F"
        />
        <path d="M19 30 C21 26 25 24 28 24" stroke="#F7A092" strokeWidth="3" />
        <path
          d="M32 19 L21 14 L28 21 L22 27 L32 23 L42 27 L36 21 L43 14 Z"
          fill="#1E6B3E"
        />
        <path d="M32 19 L32 9" />
      </g>
      <circle cx="47" cy="47" r="12" fill="#1E6B3E" stroke="#2B2118" strokeWidth="2.5" />
      <path
        d="M41.5 47.2 L45.3 51 L52.8 43.2"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export default function BrandWordmark({ size = 28 }) {
  return (
    <span className="inline-flex items-center gap-2 select-none">
      <BrandIcon size={size} />
      <span
        className="text-[22px] leading-none tracking-[-0.02em]"
        style={{ fontFamily: 'var(--font-display)', color: 'var(--ink)' }}
      >
        forage{' '}
        <span style={{ color: 'var(--spinach)' }}>check</span>
      </span>
    </span>
  )
}
