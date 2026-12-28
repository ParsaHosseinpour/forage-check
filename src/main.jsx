import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import ConfigMissing from './components/ui/ConfigMissing.jsx'
import ErrorBoundary from './components/ui/ErrorBoundary.jsx'
import PwaUpdater from './components/ui/PwaUpdater.jsx'
import { isSupabaseConfigured } from './lib/supabaseConfig'
import { initInstallPrompt } from './lib/installPrompt'
import { installChunkRecovery } from './lib/chunkRecovery'
import { applyRouteSeo } from './lib/seo'

applyRouteSeo(window.location.pathname)
installChunkRecovery()
initInstallPrompt()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {isSupabaseConfigured ? (
      <ErrorBoundary fullPage>
        <App />
        <PwaUpdater />
      </ErrorBoundary>
    ) : (
      <ConfigMissing />
    )}
  </StrictMode>,
)

window.__FORAGE_CHECK_BOOTED__ = true
