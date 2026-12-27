import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ErrorBoundary from './ErrorBoundary'

afterEach(cleanup)

function Boom({ message = 'Test boom', shouldThrow = true }) {
  if (shouldThrow) throw new Error(message)
  return <p>Recovered content</p>
}

describe('ErrorBoundary', () => {
  it('renders a calm recovery card instead of a white screen on render error', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const user = userEvent.setup()

    const { rerender } = render(
      <ErrorBoundary resetKey="a">
        <Boom shouldThrow message="Widget exploded" />
      </ErrorBoundary>,
    )

    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(screen.getByText('Something went wrong')).toBeInTheDocument()
    expect(screen.getByText('Widget exploded')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reload app' })).toBeInTheDocument()

    // Changing resetKey recovers once the underlying child stops throwing.
    rerender(
      <ErrorBoundary resetKey="b">
        <Boom shouldThrow={false} />
      </ErrorBoundary>,
    )
    expect(screen.getByText('Recovered content')).toBeInTheDocument()

    // Clicking Try again resets cleanly as well.
    rerender(
      <ErrorBoundary resetKey="c">
        <Boom shouldThrow message="Second boom" />
      </ErrorBoundary>,
    )
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(screen.getByRole('alert')).toBeInTheDocument()

    spy.mockRestore()
  })

  it('shows app updated copy for stale lazy-chunk import failures', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      sessionStorage.setItem('forage-check:chunk-reload-at', String(Date.now()))
    } catch {
      // ignore
    }

    render(
      <ErrorBoundary>
        <Boom shouldThrow message="Failed to fetch dynamically imported module: /assets/BarcodeScanner-old.js" />
      </ErrorBoundary>,
    )

    expect(screen.getByText('App updated')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reload app' })).toBeInTheDocument()

    spy.mockRestore()
  })
})
