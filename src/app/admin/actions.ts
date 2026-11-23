'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import type { UserRole } from '@/types/database'

async function requireAdmin() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { supabase, user: null, error: 'Sign in required.' as const }
  }

  const { data: profile } = await supabase
    .from('users')
    .select('role')
    .eq('id', user.id)
    .maybeSingle()

  if (profile?.role !== 'admin') {
    return { supabase, user: null, error: 'Only a superadmin can do that.' as const }
  }

  return { supabase, user, error: null }
}

function revalidateAdminSurfaces() {
  revalidatePath('/admin')
  revalidatePath('/dashboard')
  revalidatePath('/venues')
  revalidatePath('/events')
  revalidatePath('/')
}

export async function setVenueVerified(
  venueId: string,
  verified: boolean,
  note?: string | null
) {
  const { supabase, error: authError } = await requireAdmin()
  if (authError || !supabase) {
    return { error: authError ?? 'Sign in required.' }
  }

  const trimmedNote = typeof note === 'string' ? note.trim() : null
  const update: { is_verified: boolean; verification_note: string | null } = {
    is_verified: verified,
    verification_note: verified ? null : trimmedNote || null,
  }

  const { data, error } = await supabase
    .from('venues')
    .update(update)
    .eq('id', venueId)
    .select('id')

  if (error) {
    return { error: error.message }
  }

  if (!data || data.length === 0) {
    return {
      error:
        'That venue could not be updated. Run supabase/admin-overview.sql and supabase/migrations/admin-dashboard-ops.sql in the Supabase SQL editor, then try again.',
    }
  }

  revalidateAdminSurfaces()
  return { error: null }
}

export async function setVenueVerificationNote(venueId: string, note: string) {
  const { supabase, error: authError } = await requireAdmin()
  if (authError || !supabase) {
    return { error: authError ?? 'Sign in required.' }
  }

  const { data, error } = await supabase
    .from('venues')
    .update({ verification_note: note.trim() || null })
    .eq('id', venueId)
    .select('id')

  if (error) {
    return { error: error.message }
  }

  if (!data || data.length === 0) {
    return {
      error:
        'That note could not be saved. Run supabase/migrations/admin-dashboard-ops.sql in the Supabase SQL editor, then try again.',
    }
  }

  revalidatePath('/admin')
  revalidatePath('/dashboard')
  revalidatePath('/dashboard/profile')
  return { error: null }
}

export async function setEventPublished(eventId: string, published: boolean) {
  const { supabase, error: authError } = await requireAdmin()
  if (authError || !supabase) {
    return { error: authError ?? 'Sign in required.' }
  }

  if (published) {
    const { data: existing, error: loadError } = await supabase
      .from('events')
      .select('id, billing_kind, is_published')
      .eq('id', eventId)
      .maybeSingle()

    if (loadError) {
      return { error: loadError.message }
    }
    if (!existing) {
      return { error: 'Event not found.' }
    }
    if (!existing.billing_kind) {
      return {
        error:
          'Cannot republish an event that was never billed. Ask the venue owner to publish from their dashboard.',
      }
    }
  }

  const { data, error } = await supabase
    .from('events')
    .update({ is_published: published })
    .eq('id', eventId)
    .select('id')

  if (error) {
    return { error: error.message }
  }

  if (!data || data.length === 0) {
    return {
      error:
        'That event could not be updated. Run supabase/migrations/admin-dashboard-ops.sql in the Supabase SQL editor, then try again.',
    }
  }

  revalidateAdminSurfaces()
  return { error: null }
}

export async function setUserRole(userId: string, role: UserRole) {
  const { supabase, user, error: authError } = await requireAdmin()
  if (authError || !supabase || !user) {
    return { error: authError ?? 'Sign in required.' }
  }

  if (role !== 'consumer' && role !== 'venue_owner' && role !== 'admin') {
    return { error: 'Invalid role.' }
  }

  if (userId === user.id && role !== 'admin') {
    return { error: 'You cannot remove your own admin role.' }
  }

  if (role !== 'admin') {
    const { data: admins, error: adminError } = await supabase
      .from('users')
      .select('id')
      .eq('role', 'admin')

    if (adminError) {
      return { error: adminError.message }
    }

    const otherAdmins = (admins ?? []).filter((row) => row.id !== userId)
    if (otherAdmins.length === 0) {
      return { error: 'Cannot demote the last admin.' }
    }
  }

  const { data, error } = await supabase
    .from('users')
    .update({ role })
    .eq('id', userId)
    .select('id')

  if (error) {
    return { error: error.message }
  }

  if (!data || data.length === 0) {
    return {
      error:
        'That user could not be updated. Run supabase/migrations/admin-dashboard-ops.sql in the Supabase SQL editor, then try again.',
    }
  }

  revalidatePath('/admin')
  return { error: null }
}

export async function deleteVenueReview(reviewId: string) {
  const { supabase, error: authError } = await requireAdmin()
  if (authError || !supabase) {
    return { error: authError ?? 'Sign in required.' }
  }

  const { error } = await supabase.from('venue_reviews').delete().eq('id', reviewId)
  if (error) {
    return { error: error.message }
  }

  revalidatePath('/admin')
  return { error: null }
}

export async function deleteLiveUpdate(updateId: string) {
  const { supabase, error: authError } = await requireAdmin()
  if (authError || !supabase) {
    return { error: authError ?? 'Sign in required.' }
  }

  const { error } = await supabase.from('live_updates').delete().eq('id', updateId)
  if (error) {
    return { error: error.message }
  }

  revalidatePath('/admin')
  return { error: null }
}
