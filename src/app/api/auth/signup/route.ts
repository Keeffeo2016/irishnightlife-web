import {
  buildPendingVenueMetadata,
  clearPendingVenueMetadata,
} from '@/lib/auth/pending-venue'
import { normalizeEircode } from '@/lib/eircode'
import { createClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'

export async function POST(request: NextRequest) {
  try {
    const { email, password, fullName, accountType, venueName, city, county, address, eircode } = await request.json()
    const postcode = accountType === 'venue' ? normalizeEircode(typeof eircode === 'string' ? eircode : '') : null

    if (accountType === 'venue' && (!venueName || !city || !county || !address || !String(eircode ?? '').trim())) {
      return NextResponse.json(
        { error: 'Venue name, address, Eircode, city, and county are required.' },
        { status: 400 }
      )
    }

    if (accountType === 'venue' && !postcode) {
      return NextResponse.json(
        { error: 'Enter a valid Eircode, such as T12 W8RP.' },
        { status: 400 }
      )
    }

    const supabase = await createClient()

    const pendingVenue =
      accountType === 'venue'
        ? buildPendingVenueMetadata({
            name: venueName,
            address,
            city,
            county,
            eircode: postcode!,
          })
        : null

    const origin = publicOrigin(request)
    const { data: authData, error: authError } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${origin}/auth/confirm?type=signup`,
        data: {
          full_name: fullName,
          account_type: accountType,
          ...(pendingVenue ?? {}),
        },
      },
    })

    if (authError) {
      console.error('Auth error:', authError)
      return NextResponse.json(
        { error: authError.message },
        { status: 400 }
      )
    }

    if (!authData.user) {
      return NextResponse.json(
        { error: 'Failed to create user' },
        { status: 500 }
      )
    }

    // Email confirmation leaves signUp without a session, so auth.uid() is null
    // and create_venue_for_owner cannot run yet. Venue fields live in metadata
    // and are applied after confirm / first sign-in.
    if (accountType === 'venue' && authData.session) {
      const { data: venueId, error: venueError } = await supabase.rpc('create_venue_for_owner', {
        p_name: venueName,
        p_address: address,
        p_city: city,
        p_county: county,
        p_eircode: postcode,
        p_venue_type: 'pub',
        p_description: null,
      })

      if (venueError) {
        console.error('Venue creation error:', venueError)
        return NextResponse.json({ error: venueError.message }, { status: 400 })
      }

      const { error: metaError } = await supabase.auth.updateUser({
        data: clearPendingVenueMetadata(),
      })
      if (metaError) {
        console.error('Failed to clear pending venue metadata:', metaError)
      }

      console.log('Venue created with ID:', venueId)
    }

    return NextResponse.json({
      success: true,
      user: {
        id: authData.user.id,
        email: authData.user.email,
      },
      message: accountType === 'venue'
        ? authData.session
          ? 'Venue registered. It stays hidden until a superadmin approves it.'
          : 'Account created. Check your email to confirm, then sign in — your venue will be registered automatically.'
        : 'Account created. Check your email to confirm, then sign in.',
    })
  } catch (error) {
    console.error('Signup error:', error)
    return NextResponse.json(
      { error: 'An unexpected error occurred' },
      { status: 500 }
    )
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
