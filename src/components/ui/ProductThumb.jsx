import { useState } from 'react'
import { normalizeNutriscore, sanitizeImageUrl } from '../../lib/verdict'

/**
 * Framed square product thumbnail with Nutri-Score badge tucked into the corner.
 * Falls back cleanly to a colored Nutri-Score square when no image exists or fails to load.
 */
export default function ProductThumb({ entry, product, size = 48 }) {
  const [failedUrl, setFailedUrl] = useState(null)
  const target = product || entry?.product || {}
  const score = normalizeNutriscore(target.nutriscore_grade)
  const imageUrl = sanitizeImageUrl(entry?.imageUrl || target.image_front_small_url)
  const showImage = Boolean(imageUrl && failedUrl !== imageUrl)

  const gradeBg = score.grade ? score.color : 'var(--bg-sunk)'
  const gradeInk =
    score.grade === 'b' || score.grade === 'c'
      ? '#2B2118'
      : score.grade
        ? '#FFFFFF'
        : 'var(--ink-muted)'

  if (!showImage) {
    return (
      <span
        role="img"
        className="rounded-[10px] grid place-items-center font-bold shrink-0 border-[1.5px]"
        style={{
          width: size,
          height: size,
          background: gradeBg,
          color: gradeInk,
          borderColor: 'var(--ink)',
          fontSize: size >= 44 ? 16 : 12,
        }}
        aria-label={score.grade ? `Nutri-Score ${score.label}` : 'Unrated'}
      >
        {score.label}
      </span>
    )
  }

  const badgeSize = size >= 44 ? 20 : 17
  return (
    <span
      className="relative shrink-0 inline-block"
      style={{ width: size, height: size }}
    >
      <img
        src={imageUrl}
        alt=""
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setFailedUrl(imageUrl)}
        className="w-full h-full rounded-[10px] object-contain bg-white border-[1.5px] p-0.5 block"
        style={{ borderColor: 'var(--ink)' }}
      />
      <span
        role="img"
        className="absolute -bottom-1 -right-1 rounded-[6px] grid place-items-center font-bold border-[1.5px] leading-none"
        style={{
          width: badgeSize,
          height: badgeSize,
          background: gradeBg,
          color: gradeInk,
          borderColor: 'var(--ink)',
          fontSize: size >= 44 ? 10 : 9,
        }}
        aria-label={score.grade ? `Nutri-Score ${score.label}` : 'Unrated'}
      >
        {score.label}
      </span>
    </span>
  )
}
