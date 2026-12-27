import { BARCODE_FORMATS } from './constants.js'
import { validateBarcode } from './productParser.js'

export const LIVE_MAX_DIM = 720
export const SNAP_MAX_DIM = 1280
export const PHOTO_MAX_DIM = 1600

let detectorPromise = null

/**
 * Lazily loads `barcode-detector/ponyfill` backed by the self-hosted
 * `/wasm/zxing_reader.wasm` binary (zero external CDN calls).
 */
export async function loadBarcodeDetector() {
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

export function captureImageData(source, canvas, { maxDim, cropCenter = false }) {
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

export async function detectBarcodeFrame(
  detector,
  source,
  canvas,
  { maxDim = LIVE_MAX_DIM, tryCenterCrop = false } = {},
) {
  const fullData = captureImageData(source, canvas, { maxDim, cropCenter: false })
  if (!fullData) return null

  const hits = await detector.detect(fullData)
  if (Array.isArray(hits) && hits[0]?.rawValue) {
    return hits[0].rawValue
  }

  if (tryCenterCrop) {
    const cropData = captureImageData(source, canvas, {
      maxDim: Math.max(maxDim, SNAP_MAX_DIM),
      cropCenter: true,
    })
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
 * Decode an image File locally using the self-hosted ZXing WASM reader
 * (full frame + zoomed center crop for curved cartons/bottles).
 */
export async function decodeBarcodeFile(file, { detector: existingDetector } = {}) {
  const objectUrl = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.decoding = 'sync'
    await new Promise((resolve, reject) => {
      img.onload = resolve
      img.onerror = () => reject(new Error('Could not open that image.'))
      img.src = objectUrl
    })

    const detector = existingDetector || (await loadBarcodeDetector())
    const canvas = document.createElement('canvas')
    const raw = await detectBarcodeFrame(detector, img, canvas, {
      maxDim: PHOTO_MAX_DIM,
      tryCenterCrop: true,
    })
    return {
      code: raw ? validateBarcode(raw) : null,
      rawValue: raw || null,
      detector,
    }
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}
