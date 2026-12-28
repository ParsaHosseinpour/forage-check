/**
 * Tactile printed pill button matching Forage's exact visual language:
 * full pill, 2px solid #2B2118 border, hard bottom offset shadow that sinks on press.
 */
export default function Button({
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  className = '',
  ...props
}) {
  const base =
    'inline-flex items-center justify-center gap-2 font-bold rounded-full cursor-pointer select-none border-2 border-[var(--ink)] shadow-[0_3px_0_var(--ink)] transition-[transform,box-shadow,background-color,filter] duration-100 active:translate-y-[2px] active:shadow-[0_1px_0_var(--ink)] disabled:opacity-55 disabled:cursor-not-allowed disabled:shadow-none disabled:translate-y-[2px]'

  const variants = {
    primary: 'bg-[var(--brand)] text-white hover:bg-[var(--brand-hover)]',
    accent: 'bg-[var(--butter)] text-[var(--ink)] hover:brightness-95',
    secondary: 'bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--bg-sunk)]',
    danger: 'bg-[var(--surface)] text-[var(--danger)] hover:bg-[var(--danger-tint)]',
  }

  const sizes = {
    sm: 'px-4 py-1.5 text-sm',
    md: 'px-5 py-2.5 text-[15px]',
    lg: 'px-6 py-3 text-[15px]',
  }

  return (
    <button
      className={`${base} ${variants[variant] ?? variants.primary} ${sizes[size] ?? sizes.md} ${className}`}
      disabled={loading || props.disabled}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? (
        <>
          <span className="spinner" aria-hidden="true" />
          <span className="sr-only">Loading</span>
        </>
      ) : (
        children
      )}
    </button>
  )
}
