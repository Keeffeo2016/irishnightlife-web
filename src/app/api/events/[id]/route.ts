import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { hasActiveUnlimitedSubscription } from '@/lib/billing'
import { loadEventForOwner, maybeRefundPaygAndUnpublish } from '@/lib/billing-ops'
import { validateEditEventInput } from '@/lib/dashboard-validation'

type EditEventBody = {
  title?: string
  description?: string
  eventType?: string
  musicGenre?: string
  isFree?: boolean
  priceMin?: string
  priceMax?: string
  ticketUrl?: string
  startTime?: string
  endTime?: string
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: eventId } = await context.params
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const owned = await loadEventForOwner(supabase, user.id, eventId)
    if (!owned) {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 })
    }

    const body = (await request.json()) as EditEventBody
    const allowDateEdit = hasActiveUnlimitedSubscription(owned.venue)

    const validation = validateEditEventInput({
      title: typeof body.title === 'string' ? body.title : '',
      isFree: Boolean(body.isFree),
      priceMin: typeof body.priceMin === 'string' ? body.priceMin : '',
      priceMax: typeof body.priceMax === 'string' ? body.priceMax : '',
      ticketUrl: typeof body.ticketUrl === 'string' ? body.ticketUrl : '',
      allowDateEdit,
      startTime: typeof body.startTime === 'string' ? body.startTime : '',
      endTime: typeof body.endTime === 'string' ? body.endTime : '',
    })

    if (!validation.ok) {
      return NextResponse.json({ error: validation.error }, { status: 400 })
    }

    const eventType =
      typeof body.eventType === 'string' && body.eventType.trim()
        ? body.eventType.trim()
        : 'live_music'
    const description =
      typeof body.description === 'string' ? body.description.trim() || null : null
    const musicGenre =
      typeof body.musicGenre === 'string' ? body.musicGenre.trim() || null : null

    const patch: Record<string, unknown> = {
      title: validation.titleText,
      description,
      event_type: eventType,
      is_free: Boolean(body.isFree),
      price_min: validation.minPrice,
      price_max: validation.maxPrice,
      music_genre: musicGenre,
      ticket_url: validation.normalizedTicketUrl,
    }

    if (allowDateEdit && validation.startIso) {
      patch.start_time = validation.startIso
      patch.end_time = validation.endIso ?? null
    }

    const { data, error } = await supabase
      .from('events')
      .update(patch)
      .eq('id', eventId)
      .eq('venue_id', owned.venue.id)
      .select('id, slug')
      .single()

    if (error || !data) {
      console.error('Update event error:', error)
      return NextResponse.json({ error: 'Could not save the event.' }, { status: 500 })
    }

    return NextResponse.json({
      status: 'updated',
      id: data.id,
      slug: data.slug,
      dateEdited: Boolean(allowDateEdit && validation.startIso),
    })
  } catch (error) {
    console.error('Update event error:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Update failed' },
      { status: 500 }
    )
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: eventId } = await context.params
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const owned = await loadEventForOwner(supabase, user.id, eventId)
    if (!owned) {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 })
    }

    const { refunded } = await maybeRefundPaygAndUnpublish({
      event: owned.event,
      deleteEvent: true,
    })

    return NextResponse.json({ status: 'deleted', refunded })
  } catch (error) {
    console.error('Delete event error:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Delete failed' },
      { status: 500 }
    )
  }
}
