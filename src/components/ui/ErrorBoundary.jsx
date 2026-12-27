import { Component } from 'react'
import { attemptChunkReload, isChunkLoadError } from '../../lib/chunkRecovery'
import Button from './Button'

/**
 * Catches uncaught render and lazy-chunk errors so a single failure never turns
 * the entire app into a blank white screen. Displays a calm recovery card with
 * the short error message for easier troubleshooting.
 */
export default class ErrorBoundary extends Component {
  state = { error: null, reloading: false }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    console.error('Forage Check hit an error while rendering:', error, info?.componentStack)
    if (isChunkLoadError(error) && attemptChunkReload()) {
      this.setState({ reloading: true })
    }
  }

  componentDidUpdate(prev) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) {
      this.setState({ error: null, reloading: false })
    }
  }

  handleReload = () => {
    this.setState({ reloading: true })
    if (typeof navigator !== 'undefined' && navigator.serviceWorker?.getRegistration) {
      navigator.serviceWorker.getRegistration().then((reg) => {
        if (reg?.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' })
        reg?.update?.().catch(() => {})
      }).catch(() => {}).finally(() => {
        window.location.reload()
      })
      return
    }
    window.location.reload()
  }

  render() {
    if (!this.state.error) return this.props.children

    const isChunkError = isChunkLoadError(this.state.error)
    const errorMessage = String(this.state.error?.message || '').trim()

    return (
      <div
        role="alert"
        className={`${
          this.props.overlay
            ? 'fixed inset-0 z-50 grid place-items-center'
            : this.props.fullPage
              ? 'min-h-screen grid place-items-center'
              : 'py-12'
        } px-5`}
        style={{ background: 'var(--bg)', color: 'var(--ink)' }}
      >
        <div className="max-w-sm w-full mx-auto space-y-4">
          <h1 className="text-[30px]" style={{ color: 'var(--ink)' }}>
            {isChunkError ? 'App updated' : 'Something went wrong'}
          </h1>
          <p className="text-[15px] leading-relaxed m-0" style={{ color: 'var(--ink-muted)' }}>
            {this.state.reloading
              ? 'Loading the latest version of Forage Check…'
              : isChunkError
                ? 'A newer version of Forage Check is ready. Reload to continue.'
                : 'This screen hit an unexpected error. Your local scan history and Forage account are safe.'}
          </p>
          {!isChunkError && errorMessage && (
            <p
              className="text-xs font-mono break-words px-3 py-2 rounded-[10px] border m-0"
              style={{ background: 'var(--bg-sunk)', borderColor: 'var(--border)', color: 'var(--ink-muted)' }}
            >
              {errorMessage.slice(0, 200)}
            </p>
          )}
          <div className="flex flex-wrap gap-2.5 pt-1">
            {!isChunkError && (
              <Button
                type="button"
                variant="primary"
                size="md"
                onClick={() => {
                  this.setState({ error: null, reloading: false })
                  this.props.onReset?.()
                }}
              >
                Try again
              </Button>
            )}
            <Button
              type="button"
              variant={isChunkError ? 'primary' : 'secondary'}
              size="md"
              loading={this.state.reloading}
              onClick={this.handleReload}
            >
              Reload app
            </Button>
          </div>
        </div>
      </div>
    )
  }
}
