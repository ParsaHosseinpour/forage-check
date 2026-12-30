import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import NutriScoreGauge from './NutriScoreGauge'
import NovaMeter from './NovaMeter'
import ProductVerdict from './ProductVerdict'

function mockMatchMedia(reduced) {
  window.matchMedia = vi.fn().mockImplementation((query) => ({
    matches: query.includes('prefers-reduced-motion') ? reduced : false,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }))
}

describe('NutriScoreGauge and NovaMeter', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    mockMatchMedia(false)
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it('hides needle and shows Not rated when Nutri-Score grade is missing', () => {
    const { container } = render(<NutriScoreGauge grade={null} onInfo={vi.fn()} />)
    expect(screen.getByText('Not rated')).toBeInTheDocument()
    expect(container.querySelector('polygon')).toBeNull()
  })

  it('animates Nutri-Score needle after 200ms hold and lights wedges progressively', () => {
    const { container } = render(<NutriScoreGauge grade="e" onInfo={vi.fn()} />)
    const needleGroup = container.querySelector('polygon')?.parentElement
    const svg = container.querySelector('svg[viewBox="0 0 180 94"]')
    const paths = svg?.querySelectorAll('path') ?? []

    expect(svg?.getAttribute('aria-hidden')).toBe('true')
    expect(svg?.getAttribute('role')).toBeNull()
    expect(paths).toHaveLength(5)
    expect(needleGroup?.getAttribute('style')).toContain('rotate(-72deg)')
    expect(paths[0].getAttribute('fill')).toBe('#EFEDE4')

    act(() => {
      vi.advanceTimersByTime(200)
    })
    expect(needleGroup?.getAttribute('style')).toContain('rotate(72deg)')
    expect(paths[0].getAttribute('fill')).toBe('#1E6B3E')

    act(() => {
      vi.advanceTimersByTime(950)
    })
    expect(svg?.querySelectorAll('text')[1]?.getAttribute('fill')).toBe('#2B2118')
    expect(paths[4].getAttribute('fill')).toBe('#D8321F')
    expect(paths[4].getAttribute('stroke-width')).toBe('2.6')
  })

  it('staggers NOVA bars after 250ms with 130ms intervals', () => {
    const { container } = render(
      <NovaMeter nova={{ group: 3, name: 'Processed' }} onInfo={vi.fn()} />,
    )
    const bars = container.querySelectorAll('span.rounded-t-\\[6px\\]')
    expect(bars[0]).toHaveStyle({ backgroundColor: '#EFEDE4' })

    act(() => {
      vi.advanceTimersByTime(250)
    })
    expect(bars[0]).toHaveStyle({ backgroundColor: '#1E6B3E' })
    expect(bars[1]).toHaveStyle({ backgroundColor: '#EFEDE4' })

    act(() => {
      vi.advanceTimersByTime(130)
    })
    expect(bars[1]).toHaveStyle({ backgroundColor: '#FFD23F' })
    expect(bars[2]).toHaveStyle({ backgroundColor: '#EFEDE4' })

    act(() => {
      vi.advanceTimersByTime(130)
    })
    expect(bars[2]).toHaveStyle({ backgroundColor: '#F28A1E' })
    expect(bars[3]).toHaveStyle({ backgroundColor: '#EFEDE4' })
  })

  it('renders final state immediately when prefers-reduced-motion is enabled', () => {
    mockMatchMedia(true)
    const { container } = render(
      <>
        <NutriScoreGauge grade="d" onInfo={vi.fn()} />
        <NovaMeter nova={{ group: 4, name: 'Ultra-processed' }} onInfo={vi.fn()} />
      </>,
    )
    const needleGroup = container.querySelector('polygon')?.parentElement
    expect(needleGroup?.getAttribute('style')).toContain('rotate(36deg)')
    expect(needleGroup?.getAttribute('style')).toContain('transition: none')

    const bars = container.querySelectorAll('span.rounded-t-\\[6px\\]')
    expect(bars[3]).toHaveStyle({ backgroundColor: '#D8321F' })
  })

  it('opens scale explainer bottom sheets when tapping Nutri-Score or NOVA in ProductVerdict', async () => {
    vi.useRealTimers()
    mockMatchMedia(true)
    const user = userEvent.setup()

    render(
      <ProductVerdict
        product={{
          code: '3017620422003',
          product_name: 'Nutella',
          brands: 'Ferrero',
          nutriscore_grade: 'e',
          nova_group: 4,
          nutriments: { sugars_100g: 56.3 },
        }}
        onAddToForage={vi.fn()}
        onScanAnother={vi.fn()}
      />,
    )

    await user.click(screen.getByRole('button', { name: /Nutri-Score E/i }))
    expect(screen.getByRole('dialog')).toHaveTextContent(/Nutri-Score \(A–E\)/)
    await user.click(screen.getByRole('button', { name: /Got it/i }))
    expect(screen.queryByRole('dialog')).toBeNull()

    await user.click(screen.getByRole('button', { name: /NOVA 4/i }))
    expect(screen.getByRole('dialog')).toHaveTextContent(/NOVA groups \(1–4\)/)
  })
})
