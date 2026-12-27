import { getFactualFlags, normalizeNova, normalizeNutriscore } from './verdict.js'

const NUTRI_ORDER = [
  { grade: 'a', label: 'A', color: '#1E6B3E' },
  { grade: 'b', label: 'B', color: '#6DA843' },
  { grade: 'c', label: 'C', color: '#FFD23F' },
  { grade: 'd', label: 'D', color: '#F28A1E' },
  { grade: 'e', label: 'E', color: '#D8321F' },
]

/**
 * Pure, privacy-first label stats derived strictly from items the user
 * actually added to their Forage fridge (`addedToForage === true`).
 * Zero network calls, zero tracking.
 */
export function computeScanStats(entries, { now = Date.now(), maxFlags = 5 } = {}) {
  const list = Array.isArray(entries)
    ? entries.filter((e) => e && e.product && e.addedToForage === true)
    : []
  const nowDate = new Date(now)
  const curYear = nowDate.getFullYear()
  const curMonth = nowDate.getMonth()

  let thisMonth = 0

  const nutriCounts = { a: 0, b: 0, c: 0, d: 0, e: 0, unknown: 0 }
  const novaCounts = { 1: 0, 2: 0, 3: 0, 4: 0, unknown: 0 }
  const flagMap = new Map()

  for (const entry of list) {
    const addedMs = Date.parse(entry.addedAt || entry.scannedAt || '')
    if (Number.isFinite(addedMs)) {
      const d = new Date(addedMs)
      if (d.getFullYear() === curYear && d.getMonth() === curMonth) {
        thisMonth += 1
      }
    }

    const ns = normalizeNutriscore(entry.product?.nutriscore_grade)
    if (ns.grade) nutriCounts[ns.grade] += 1
    else nutriCounts.unknown += 1

    const nv = normalizeNova(entry.product?.nova_group)
    if (nv.group) novaCounts[nv.group] += 1
    else novaCounts.unknown += 1

    const flags = getFactualFlags(entry.product)
    for (const flag of flags) {
      const key = flag.id === 'additives-listed' ? 'additives-listed' : flag.id
      const label = flag.id === 'additives-listed' ? 'Additives listed' : flag.label
      const prev = flagMap.get(key)
      if (prev) {
        prev.count += 1
      } else {
        flagMap.set(key, { id: key, label, tone: flag.tone, count: 1 })
      }
    }
  }

  const ratedNutri = nutriCounts.a + nutriCounts.b + nutriCounts.c + nutriCounts.d + nutriCounts.e
  const nutriSegments = NUTRI_ORDER.map((item) => {
    const count = nutriCounts[item.grade]
    return {
      ...item,
      count,
      pct: ratedNutri > 0 ? Math.round((count / ratedNutri) * 1000) / 10 : 0,
    }
  })

  const ratedNova = novaCounts[1] + novaCounts[2] + novaCounts[3] + novaCounts[4]

  const topFlags = [...flagMap.values()]
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .slice(0, maxFlags)

  return {
    total: list.length,
    thisMonth,
    addedToForage: list.length,
    nutriscore: {
      counts: nutriCounts,
      ratedTotal: ratedNutri,
      segments: nutriSegments,
    },
    nova: {
      counts: novaCounts,
      ratedTotal: ratedNova,
    },
    topFlags,
  }
}
