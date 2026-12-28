/**
 * Lightweight health check endpoint (`GET /api/health`).
 * Returns no secrets, no PII, and performs zero database queries.
 */
export function createHealthHandler({ now = () => new Date() } = {}) {
  return function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store')

    if (req.method !== 'GET') {
      res.setHeader('Allow', 'GET')
      return res.status(405).json({
        error: 'method_not_allowed',
        message: 'Method not allowed. Use GET /api/health.',
      })
    }

    return res.status(200).json({
      status: 'ok',
      timestamp: now().toISOString(),
    })
  }
}

export default createHealthHandler()
