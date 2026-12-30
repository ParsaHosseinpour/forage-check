import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const mockState = vi.hoisted(() => ({
  user: { id: 'user-a', email: 'a@example.com' },
  lookupCalls: [],
}))

vi.mock('./hooks/useAuth', () => ({
  useAuth: () => ({ user: mockState.user, loading: false }),
}))

vi.mock('./hooks/useInstallPrompt', () => ({
  useInstallPrompt: () => ({ canInstall: false, install: vi.fn() }),
}))

vi.mock('./lib/checkApi', () => ({
  lookupProduct: vi.fn((code, { signal } = {}) => {
    let resolve
    const promise = new Promise((r) => {
      resolve = r
    })
    mockState.lookupCalls.push({ code, signal, resolve })
    return promise
  }),
}))

vi.mock('./lib/supabase', () => ({
  signOut: vi.fn(async () => {}),
}))

import App from './App'

describe('App lookup race cancellation and account isolation', () => {
  beforeEach(() => {
    localStorage.clear()
    mockState.user = { id: 'user-a', email: 'a@example.com' }
    mockState.lookupCalls = []
    window.matchMedia = vi.fn().mockImplementation((query) => ({
      matches: query.includes('prefers-reduced-motion'),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
  })

  afterEach(() => {
    cleanup()
  })

  it('ignores a slow older lookup after a newer barcode lookup finishes', async () => {
    const user = userEvent.setup()
    render(<App />)

    const input = screen.getByLabelText(/8–14 digit barcode/i)
    await user.type(input, '11111111')
    await user.click(within(input.closest('form')).getByRole('button', { name: /^Check$/i }))
    expect(mockState.lookupCalls).toHaveLength(1)

    // Go back home while lookup 1 is still pending, then start lookup 2.
    await user.click(screen.getByRole('button', { name: /Forage Check home/i }))
    expect(mockState.lookupCalls[0].signal.aborted).toBe(true)

    const input2 = screen.getByLabelText(/8–14 digit barcode/i)
    await user.clear(input2)
    await user.type(input2, '22222222')
    await user.click(within(input2.closest('form')).getByRole('button', { name: /^Check$/i }))
    expect(mockState.lookupCalls).toHaveLength(2)

    await act(async () => {
      mockState.lookupCalls[1].resolve({
        status: 'found',
        cacheStatus: 'hit',
        product: { code: '22222222', product_name: 'Newer Oats' },
      })
    })
    expect(screen.getByText('Newer Oats')).toBeInTheDocument()

    // Late resolution of the superseded request must not overwrite the verdict.
    await act(async () => {
      mockState.lookupCalls[0].resolve({
        status: 'found',
        cacheStatus: 'hit',
        product: { code: '11111111', product_name: 'Stale Milk' },
      })
    })
    expect(screen.getByText('Newer Oats')).toBeInTheDocument()
    expect(screen.queryByText('Stale Milk')).toBeNull()
  })

  it('resets workspace state when user.id changes', async () => {
    const user = userEvent.setup()
    const { rerender } = render(<App />)

    const input = screen.getByLabelText(/8–14 digit barcode/i)
    await user.type(input, '33333333')
    await user.click(within(input.closest('form')).getByRole('button', { name: /^Check$/i }))

    await act(async () => {
      mockState.lookupCalls[0].resolve({
        status: 'found',
        cacheStatus: 'hit',
        product: { code: '33333333', product_name: 'Account A Item' },
      })
    })
    expect(screen.getByText('Account A Item')).toBeInTheDocument()

    mockState.user = { id: 'user-b', email: 'b@example.com' }
    rerender(<App />)

    expect(screen.queryByText('Account A Item')).toBeNull()
    expect(screen.getByLabelText(/8–14 digit barcode/i)).toBeInTheDocument()
  })
})
