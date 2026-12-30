import { BARCODE_FORMATS } from './constants.js'
import { validateBarcode } from './productParser.js'

export const SNAP_MAX_DIM = 1280
export const PHOTO_MAX_DIM = 1600
export const MAX_IMAGE_BYTES = 15 * 1024 * 1024 // 15 MB
export const MAX_IMAGE_SIDE_PX = 12_000
export const MAX_IMAGE_PIXELS = 64_000_000
export const DECODE_TIMEOUT_MS = 10_000

const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
])
const ALLOWED_IMAGE_EXT_RE = /\.(?:jpe?g|png|webp|heic|heif)$/i

let detectorPromise = null

export function validateImageFile(file) {
  if (!file) return { ok: false, message: 'No image selected.' }
  if (typeof file.size === 'number' && file.size > MAX_IMAGE_BYTES) {
    return {
      ok: false,
      message: 'That photo is larger than 15 MB. Try a smaller photo or type the barcode digits.',
    }
  }
  const mime = String(file.type || '').trim().toLowerCase()
  const name = String(file.name || '').trim()
  const validMime = mime ? ALLOWED_IMAGE_TYPES.has(mime) : false
  const validExt = !mime && name ? ALLOWED_IMAGE_EXT_RE.test(name) : false
  if (!validMime && !validExt) {
    return {
      ok: false,
      message: 'Please choose a JPEG, PNG, WebP, or HEIC photo.',
    }
  }
  return { ok: true }
}

function withTimeout(promise, ms, message) {
  let timer = null
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms)
  })
  return Promise.race([promise, timeout]).finally(() => {
    if (timer !== null) clearTimeout(timer)
  })
}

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
  { maxDim = SNAP_MAX_DIM, tryCenterCrop = false } = {},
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
export async function decodeBarcodeFile(
  file,
  { detector: existingDetector, timeoutMs = DECODE_TIMEOUT_MS } = {},
) {
  const check = validateImageFile(file)
  if (!check.ok) {
    const err = new Error(check.message)
    err.userFacing = true
    throw err
  }

  const objectUrl = URL.createObjectURL(file)
  const canvas = document.createElement('canvas')
  try {
    const result = await withTimeout(
      (async () => {
        const img = new Image()
        img.decoding = 'sync'
        await new Promise((resolve, reject) => {
          img.onload = resolve
          img.onerror = () => reject(new Error('Could not open that image.'))
          img.src = objectUrl
        })

        const w = img.naturalWidth || 0
        const h = img.naturalHeight || 0
        if (w <= 0 || h <= 0 || w > MAX_IMAGE_SIDE_PX || h > MAX_IMAGE_SIDE_PX || w * h > MAX_IMAGE_PIXELS) {
          const err = new Error('That photo resolution is too large to decode safely. Try a closer crop or type the barcode digits.')
          err.userFacing = true
          throw err
        }

        const detector = existingDetector || (await loadBarcodeDetector())
        const raw = await detectBarcodeFrame(detector, img, canvas, {
          maxDim: PHOTO_MAX_DIM,
          tryCenterCrop: true,
        })
        return {
          code: raw ? validateBarcode(raw) : null,
          rawValue: raw || null,
          detector,
        }
      })(),
      timeoutMs,
      'Reading that photo took too long. Try a sharper shot or type the barcode digits.',
    )
    return result
  } finally {
    canvas.width = 0
    canvas.height = 0
    URL.revokeObjectURL(objectUrl)
  }
}
