import { describe, expect, it } from 'vitest'
import { MAX_IMAGE_BYTES, validateImageFile } from './barcodeDecoder.js'

describe('barcodeDecoder validateImageFile', () => {
  it('accepts allowlisted image MIME types and extension fallback', () => {
    expect(validateImageFile({ type: 'image/jpeg', size: 1024, name: 'a.jpg' })).toEqual({ ok: true })
    expect(validateImageFile({ type: 'image/png', size: 1024, name: 'a.png' })).toEqual({ ok: true })
    expect(validateImageFile({ type: 'image/webp', size: 1024, name: 'a.webp' })).toEqual({ ok: true })
    expect(validateImageFile({ type: 'image/heic', size: 1024, name: 'a.heic' })).toEqual({ ok: true })
    expect(validateImageFile({ type: '', size: 1024, name: 'photo.HEIF' })).toEqual({ ok: true })
  })

  it('rejects missing files, files over 15 MB, and disallowed MIME types', () => {
    expect(validateImageFile(null).ok).toBe(false)
    expect(validateImageFile({ type: 'image/jpeg', size: MAX_IMAGE_BYTES + 1, name: 'big.jpg' }).ok).toBe(false)
    expect(validateImageFile({ type: 'image/svg+xml', size: 1024, name: 'x.svg' }).ok).toBe(false)
    expect(validateImageFile({ type: 'application/pdf', size: 1024, name: 'doc.pdf' }).ok).toBe(false)
    expect(validateImageFile({ type: '', size: 1024, name: 'script.js' }).ok).toBe(false)
  })
})
