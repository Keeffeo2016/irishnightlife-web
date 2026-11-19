import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { loadEventForOwner, maybeRefundPaygAndUnpublish } from '@/lib/billing-ops'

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
