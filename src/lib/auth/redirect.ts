export function safeNextPath(value: string | null, fallback = '/') {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) {
    return fallback
  }
  return value
}

export function pathAfterSignIn(role: string | null | undefined, next: string) {
  // Password recovery must land on the reset form for every role.
  if (next === '/auth/reset-password' || next.startsWith('/auth/reset-password?')) {
    return next
  }
  // Allow finishing venue registration after email confirm / first sign-in.
  if (next === '/auth/complete-venue' || next.startsWith('/auth/complete-venue?')) {
    return next
  }
  if (role === 'venue_owner') return '/dashboard'
  return next
}
