import { createClient } from '@/lib/supabase/client'
import type { EventClickAction } from '@/lib/event-analytics'

const recording = new Set<string>()
const DEDUPE_MS = 30_000

export async function recordEventClick(
  eventId: string,
  action: EventClickAction
): Promise<void> {
  if (typeof window === 'undefined') return
  if (!eventId || (action !== 'ticket' && action !== 'directions')) return

  const key = `${eventId}:${action}`
  const storageKey = `event-click:${key}`
  const seenAt = Number(sessionStorage.getItem(storageKey) ?? 0)
  if (Date.now() - seenAt < DEDUPE_MS || recording.has(key)) return

  recording.add(key)
  const supabase = createClient()
  const result = await supabase.from('event_clicks').insert({
    event_id: eventId,
    action,
  })
  recording.delete(key)
  if (result.error) return
  sessionStorage.setItem(storageKey, String(Date.now()))
}
