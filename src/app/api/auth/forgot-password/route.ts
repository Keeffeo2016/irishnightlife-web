import { createClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const email = typeof body.email === 'string' ? body.email.trim() : ''

    if (!email || !email.includes('@')) {
      return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400 })
    }

    const supabase = await createClient()
    const origin = publicOrigin(request)
    const redirectTo = `${origin}/auth/callback?next=${encodeURIComponent('/auth/reset-password')}`

    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo })

    if (error) {
      console.error('Forgot password error:', error)
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    // Same message whether or not the account exists (avoid email enumeration).
    return NextResponse.json({
      success: true,
      message: 'If an account exists for that email, we sent a reset link. Check your inbox.',
    })
  } catch (error) {
    console.error('Forgot password error:', error)
    return NextResponse.json({ error: 'An unexpected error occurred' }, { status: 500 })
  }
}

function publicOrigin(request: NextRequest) {
  const { origin } = new URL(request.url)
  if (process.env.NODE_ENV === 'development') return origin

  const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim()
  if (forwardedHost && /^[a-z0-9.-]+(?::\d+)?$/i.test(forwardedHost)) {
    return `https://${forwardedHost}`
  }
  return origin
}
