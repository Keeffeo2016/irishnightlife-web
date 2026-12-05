/**
 * Canonical app origin for auth email links and server-side redirects.
 * Never derives production origins from Host or X-Forwarded-Host.
 */
export function getAuthRedirectOrigin(requestUrl: string): string {
  const configured = normalizeConfiguredOrigin(process.env.NEXT_PUBLIC_APP_URL)
  if (configured) {
    return configured
  }

  try {
    const { origin, hostname } = new URL(requestUrl)
    if (isLocalHostname(hostname)) {
      return origin
    }
  } catch {
    // fall through
  }

  if (process.env.NODE_ENV === 'development') {
    return 'http://localhost:3000'
  }

  throw new Error('NEXT_PUBLIC_APP_URL is not configured')
}

function normalizeConfiguredOrigin(raw: string | undefined): string | null {
  const trimmed = raw?.trim().replace(/\/$/, '')
  if (!trimmed) {
    return null
  }

  try {
    const url = new URL(trimmed.includes('://') ? trimmed : `https://${trimmed}`)
    if (url.protocol === 'http:' || url.protocol === 'https:') {
      return url.origin
    }
  } catch {
    return null
  }

  return null
}

function isLocalHostname(hostname: string): boolean {
  return (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '[::1]'
  )
}