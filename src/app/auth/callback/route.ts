import { NextResponse } from 'next/server'
import { ensurePendingVenueForUser } from '@/lib/auth/pending-venue'
import { pathAfterSignIn, safeNextPath } from '@/lib/auth/redirect'
import { getAuthRedirectOrigin } from '@/lib/auth/site-url'
import { createClient } from '@/lib/supabase/server'

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const code = searchParams.get('code')
  const next = safeNextPath(searchParams.get('next'))
  const providerError = searchParams.get('error_description') || searchParams.get('error')
  const origin = getAuthRedirectOrigin(request.url)

  if (providerError && !code) {
    return NextResponse.redirect(`${origin}/auth/login?error=${encodeURIComponent(clip(providerError))}`)
  }

  if (code) {
    const supabase = await createClient()
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) {
      await ensurePendingVenueForUser(supabase)
      const { data: { user } } = await supabase.auth.getUser()
      const { data: profile } = user
        ? await supabase.from('users').select('role').eq('id', user.id).maybeSingle()
        : { data: null }
      return NextResponse.redirect(`${origin}${pathAfterSignIn(profile?.role, next)}`)
    }
  }

  return NextResponse.redirect(
    `${origin}/auth/login?error=${encodeURIComponent('Sign-in could not be completed. Try again.')}`
  )
}

function clip(value: string) {
  return value.replace(/\s+/g, ' ').slice(0, 200)
}
