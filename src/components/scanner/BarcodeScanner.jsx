import { useCallback, useEffect, useRef, useState } from 'react'
import { Camera, Keyboard, ScanBarcode, X } from 'lucide-react'
import { BARCODE_FORMATS } from '../../lib/constants'
import { validateBarcode } from '../../lib/productParser'

const LIVE_SCAN_INTERVAL_MS = 280
const LIVE_MAX_DIM = 720
const SNAP_MAX_DIM = 1280
const DUPLICATE_DEBOUNCE_MS = 2_500

let detectorPromise = null

async function loadDetector() {
  if (!detectorPromise) {
    detectorPromise = (async () => {
      const { BarcodeDetector, prepareZXingModule } = await import('barcode-detector/ponyfill')
      await prepareZXingModule({
        overrides: {
          locateFile: (path, prefix) =>
            path.endsWith('.wasm') ? '/wasm/zxing_reader.wasm' : `${prefix}${path}`,
        },
        fireImmediately: true,
      })
      return new BarcodeDetector({ formats: BARCODE_FORMATS })
    })().catch((err) => {
      detectorPromise = null
      throw err
    })
  }
  return detectorPromise
}

function captureImageData(source, canvas, { maxDim, cropCenter = false }) {
  const swFull = source.videoWidth || source.naturalWidth || source.width || 0
  const shFull = source.videoHeight || source.naturalHeight || source.height || 0
  if (!swFull || !shFull) return null

  const sw = cropCenter ? Math.round(swFull * 0.76) : swFull
  const sh = cropCenter ? Math.round(shFull * 0.46) : shFull
  const sx = cropCenter ? Math.round((swFull - sw) / 2) : 0
  const sy = cropCenter ? Math.round((shFull - sh) / 2) : 0

  const scale = Math.min(1, maxDim / Math.max(sw, sh))
  const tw = Math.max(1, Math.round(sw * scale))
  const th = Math.max(1, Math.round(sh * scale))

  canvas.width = tw
  canvas.height = th
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, tw, th)
  return ctx.getImageData(0, 0, tw, th)
}

async function detectFrame(detector, source, canvas, { maxDim = LIVE_MAX_DIM, tryCenterCrop = false } = {}) {
  const fullData = captureImageData(source, canvas, { maxDim, cropCenter: false })
  if (!fullData) return null

  const hits = await detector.detect(fullData)
  if (Array.isArray(hits) && hits[0]?.rawValue) {
    return hits[0].rawValue
  }

  if (tryCenterCrop) {
    const cropData = captureImageData(source, canvas, { maxDim: SNAP_MAX_DIM, cropCenter: true })
    if (cropData) {
      const cropHits = await detector.detect(cropData)
      if (Array.isArray(cropHits) && cropHits[0]?.rawValue) {
        return cropHits[0].rawValue
      }
    }
  }
  return null
}

/**
 * Live EAN/UPC barcode scanner tailored for iOS Safari & Android Chrome:
 * - Self-hosted ZXing WASM via barcode-detector/ponyfill
 * - Downscaled offscreen canvas ImageData (avoids <video> decode stalls)
 * - Immediate camera teardown on close, match, unmount, or background tab
 */
export default function BarcodeScanner({ onDetect, onClose, onManualFallback }) {
  const [status, setStatus] = useState('starting') // starting | live | error
  const [errorMessage, setErrorMessage] = useState('')
  const [scanningNow, setScanningNow] = useState(false)
  const [snapFeedback, setSnapFeedback] = useState('')

  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const streamRef = useRef(null)
  const detectorRef = useRef(null)
  const timerRef = useRef(null)
  const busyRef = useRef(false)
  const closedRef = useRef(false)
  const lastMatchRef = useRef({ code: '', at: 0 })
  const fileInputRef = useRef(null)

  const stopCamera = useCallback(() => {
    if (timerRef.current != null) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
    const stream = streamRef.current
    if (stream) {
      for (const track of stream.getTracks()) {
        try {
          track.stop()
        } catch {
          // ignore
        }
      }
      streamRef.current = null
    }
    const video = videoRef.current
    if (video) {
      try {
        video.pause()
        video.srcObject = null
      } catch {
        // ignore
      }
    }
  }, [])

  const handleMatch = useCallback((rawValue) => {
    const code = validateBarcode(rawValue)
    if (!code) return false
    const now = Date.now()
    if (lastMatchRef.current.code === code && now - lastMatchRef.current.at < DUPLICATE_DEBOUNCE_MS) {
      return false
    }
    lastMatchRef.current = { code, at: now }
    closedRef.current = true
    stopCamera()
    onDetect(code)
    return true
  }, [onDetect, stopCamera])

  const handleClose = useCallback(() => {
    closedRef.current = true
    stopCamera()
    onClose()
  }, [onClose, stopCamera])

  useEffect(() => {
    closedRef.current = false
    let loopActive = true

    const scheduleNext = () => {
      if (!loopActive || closedRef.current) return
      timerRef.current = setTimeout(tick, LIVE_SCAN_INTERVAL_MS)
    }

    const tick = async () => {
      if (!loopActive || closedRef.current) return
      const video = videoRef.current
      const detector = detectorRef.current
      if (!busyRef.current && video && detector && video.readyState >= 2) {
        busyRef.current = true
        try {
          const canvas = canvasRef.current || (canvasRef.current = document.createElement('canvas'))
          const raw = await detectFrame(detector, video, canvas, { maxDim: LIVE_MAX_DIM, tryCenterCrop: false })
          if (raw && !closedRef.current && handleMatch(raw)) {
            return
          }
        } catch {
          // Ignore single-frame decode hiccups and keep scanning calmly.
        } finally {
          busyRef.current = false
        }
      }
      scheduleNext()
    }

    async function start() {
      if (!navigator?.mediaDevices?.getUserMedia) {
        setStatus('error')
        setErrorMessage('Live camera access is unavailable in this browser. Type the barcode or snap a photo instead.')
        return
      }

      try {
        const [detector, stream] = await Promise.all([
          loadDetector(),
          navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: 'environment' },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
            audio: false,
          }),
        ])

        if (closedRef.current) {
          for (const track of stream.getTracks()) track.stop()
          return
        }

        detectorRef.current = detector
        streamRef.current = stream

        const video = videoRef.current
        if (video) {
          video.srcObject = stream
          await video.play().catch(() => {})
        }

        setStatus('live')
        scheduleNext()
      } catch (err) {
        if (closedRef.current) return
        stopCamera()
        setStatus('error')
        if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
          setErrorMessage('Camera permission was denied. Allow camera access in your browser settings, snap a photo, or type the barcode.')
        } else {
          setErrorMessage('Could not start the camera right now. Try typing the barcode or taking a photo.')
        }
      }
    }

    const onVisibilityChange = () => {
      if (document.hidden) {
        handleClose()
      }
    }
    const onKeyDown = (e) => {
      if (e.key === 'Escape') handleClose()
    }

    document.addEventListener('visibilitychange', onVisibilityChange)
    window.addEventListener('keydown', onKeyDown)
    start()

    return () => {
      loopActive = false
      closedRef.current = true
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('keydown', onKeyDown)
      stopCamera()
    }
  }, [handleClose, handleMatch, stopCamera])

  const handleScanNow = async () => {
    const video = videoRef.current
    if (!video || video.readyState < 2 || busyRef.current) return
    busyRef.current = true
    setScanningNow(true)
    setSnapFeedback('')

    try {
      const detector = detectorRef.current || (await loadDetector())
      detectorRef.current = detector
      const canvas = canvasRef.current || (canvasRef.current = document.createElement('canvas'))
      const raw = await detectFrame(detector, video, canvas, { maxDim: SNAP_MAX_DIM, tryCenterCrop: true })
      if (raw && handleMatch(raw)) {
        return
      }
      setSnapFeedback('No barcode read — hold steady with good light and try again.')
    } catch {
      setSnapFeedback('Could not scan that frame. Try holding closer or type the digits.')
    } finally {
      busyRef.current = false
      setScanningNow(false)
    }
  }

  const handlePhotoSelected = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    setSnapFeedback('')
    setScanningNow(true)
    const objectUrl = URL.createObjectURL(file)
    try {
      const img = new Image()
      await new Promise((resolve, reject) => {
        img.onload = resolve
        img.onerror = () => reject(new Error('Could not open image'))
        img.src = objectUrl
      })
      const detector = detectorRef.current || (await loadDetector())
      detectorRef.current = detector
      const canvas = canvasRef.current || (canvasRef.current = document.createElement('canvas'))
      const raw = await detectFrame(detector, img, canvas, { maxDim: 1600, tryCenterCrop: true })
      if (raw && handleMatch(raw)) {
        return
      }
      setErrorMessage('No barcode detected in that photo. Try a sharper angle or type the digits.')
    } catch {
      setErrorMessage('Could not read the barcode from that photo.')
    } finally {
      URL.revokeObjectURL(objectUrl)
      setScanningNow(false)
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Barcode scanner"
      className="fixed inset-0 z-50 flex flex-col"
      style={{ background: '#1B1612', color: '#FFFFFF' }}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        tabIndex={-1}
        aria-label="Take a barcode photo"
        onChange={handlePhotoSelected}
      />

      {/* Top bar */}
      <div
        className="flex items-center justify-between px-4 h-14 border-b shrink-0"
        style={{
          borderColor: 'rgba(255,255,255,0.12)',
          paddingTop: 'env(safe-area-inset-top, 0px)',
        }}
      >
        <div className="flex items-center gap-2">
          <ScanBarcode size={18} strokeWidth={2} style={{ color: 'var(--butter)' }} aria-hidden="true" />
          <span className="text-[15px] font-semibold">Scan barcode</span>
        </div>

        {status === 'live' && (
          <span
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium"
            style={{ background: 'rgba(30, 107, 62, 0.28)', border: '1px solid rgba(169, 212, 181, 0.45)', color: '#E3F1E3' }}
          >
            <span className="w-2 h-2 rounded-full" style={{ background: '#6ED492' }} aria-hidden="true" />
            Scanning live
          </span>
        )}

        <button
          type="button"
          onClick={handleClose}
          aria-label="Close scanner"
          className="w-9 h-9 rounded-full grid place-items-center hover:bg-white/10 cursor-pointer"
          style={{ color: '#FFFFFF' }}
        >
          <X size={20} />
        </button>
      </div>

      {/* Viewfinder */}
      <div className="relative flex-1 overflow-hidden flex items-center justify-center bg-black">
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          className="w-full h-full object-cover"
          style={{ display: status === 'error' ? 'none' : 'block' }}
        />

        {status === 'starting' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center" style={{ background: '#1B1612' }}>
            <span className="spinner" style={{ width: 22, height: 22, color: 'var(--butter)' }} />
            <p className="text-sm text-white/80 m-0">Starting camera and barcode reader…</p>
          </div>
        )}

        {status === 'live' && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-6" aria-hidden="true">
            <div
              className="relative w-full max-w-[300px] aspect-[16/9] rounded-[12px] overflow-hidden"
              style={{ border: '1.5px solid rgba(255,210,63,0.75)' }}
            >
              <span className="absolute top-0 left-0 w-6 h-6 border-t-[3px] border-l-[3px] rounded-tl-[10px]" style={{ borderColor: '#FFD23F' }} />
              <span className="absolute top-0 right-0 w-6 h-6 border-t-[3px] border-r-[3px] rounded-tr-[10px]" style={{ borderColor: '#FFD23F' }} />
              <span className="absolute bottom-0 left-0 w-6 h-6 border-b-[3px] border-l-[3px] rounded-bl-[10px]" style={{ borderColor: '#FFD23F' }} />
              <span className="absolute bottom-0 right-0 w-6 h-6 border-b-[3px] border-r-[3px] rounded-br-[10px]" style={{ borderColor: '#FFD23F' }} />
              <div className="scan-line absolute inset-x-3 top-3 h-[2px]" style={{ background: '#6ED492' }} />
            </div>
          </div>
        )}

        {status === 'error' && (
          <div className="max-w-sm px-6 text-center space-y-4">
            <p className="text-[15px] leading-relaxed text-white/90 m-0">{errorMessage}</p>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-[10px] text-[15px] font-semibold cursor-pointer"
              style={{ background: 'var(--butter)', color: 'var(--ink)' }}
            >
              <Camera size={17} />
              Take photo instead
            </button>
          </div>
        )}
      </div>

      {/* Controls */}
      <div
        className="px-5 pt-4 space-y-2.5 border-t shrink-0"
        style={{
          background: '#1B1612',
          borderColor: 'rgba(255,255,255,0.12)',
          paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom, 0px))',
        }}
      >
        {snapFeedback && (
          <p role="status" className="text-xs text-center m-0" style={{ color: 'var(--butter)' }}>
            {snapFeedback}
          </p>
        )}

        {status === 'live' && (
          <button
            type="button"
            onClick={handleScanNow}
            disabled={scanningNow}
            className="w-full h-12 rounded-[12px] font-semibold text-[15px] text-white inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70"
            style={{ background: 'var(--brand)' }}
          >
            {scanningNow ? <span className="spinner" /> : <ScanBarcode size={18} strokeWidth={2} />}
            {scanningNow ? 'Checking frame…' : 'Scan now'}
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            closedRef.current = true
            stopCamera()
            onManualFallback()
          }}
          className="w-full h-11 rounded-[12px] font-medium text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
          style={{
            background: 'rgba(255,255,255,0.08)',
            border: '1px solid rgba(255,255,255,0.2)',
            color: '#FFFFFF',
          }}
        >
          <Keyboard size={16} />
          Type barcode manually
        </button>

        <p className="text-[11px] text-center m-0" style={{ color: 'rgba(255,255,255,0.58)' }}>
          Supports EAN-13, EAN-8, UPC-A, and UPC-E. Runs locally on your device.
        </p>
      </div>
    </div>
  )
}
