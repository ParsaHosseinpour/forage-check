/**
 * Full-bleed color-blocked hero band matching Forage's PageHeader signature.
 * Sits edge-to-edge immediately beneath the white top bar with a crisp 2.5px ink edge.
 */
export default function PageBand({ bg, ink = '#2B2118', title, subtitle, actions }) {
  return (
    <section
      style={{
        background: bg,
        color: ink,
        borderBottom: '2.5px solid var(--ink)',
      }}
    >
      <div className="max-w-lg mx-auto px-4 pt-5 pb-5 space-y-3.5">
        <div className="space-y-1 min-w-0">
          <h1
            className="text-[2.15rem] leading-[1.06] tracking-[-0.02em]"
            style={{ color: ink }}
          >
            {title}
          </h1>
          {subtitle && (
            <p
              className="text-[15px] leading-snug m-0 truncate"
              style={{ color: ink, opacity: ink === '#FFFFFF' ? 0.9 : 0.8 }}
            >
              {subtitle}
            </p>
          )}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
      </div>
    </section>
  )
}
