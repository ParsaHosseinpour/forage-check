import { useSyncExternalStore } from 'react'
import {
  getInstallState,
  isIosBrowser,
  promptInstall,
  subscribeInstall,
} from '../lib/installPrompt'

/** Shared PWA install state (`available` | `installed` | `none`) plus iOS Safari detection. */
export function useInstallPrompt() {
  const state = useSyncExternalStore(subscribeInstall, getInstallState, () => 'none')
  const installed = state === 'installed'
  const canInstall = state === 'available'
  const isIos = isIosBrowser() && !installed && !canInstall

  return { state, canInstall, installed, isIos, install: promptInstall }
}
