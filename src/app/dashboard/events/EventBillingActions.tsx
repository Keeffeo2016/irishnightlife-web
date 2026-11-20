'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { PublishLimitDialog } from '@/components/billing/PublishLimitDialog'
import { Button } from '@/components/ui/button'

type PublishResponse = {
  status?: string
  checkoutUrl?: string
  error?: string
  freeUsed?: number
  freeRemaining?: number
}

export function EventBillingActions({
  eventId,
  isPublished,
}: {
  eventId: string
  isPublished: boolean
}) {
  const router = useRouter()
  const [loading, setLoading] = useState<'publish' | 'unpublish' | 'delete' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [limitOpen, setLimitOpen] = useState(false)
  const [freeUsed, setFreeUsed] = useState<number | undefined>(undefined)

  async function publish() {
    setLoading('publish')
    setError(null)
    try {
      const response = await fetch(`/api/events/${eventId}/publish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ startCheckout: false }),
      })
      const data = (await response.json()) as PublishResponse

      if (data.status === 'requires_payment' || data.status === 'past_due') {
        setFreeUsed(data.freeUsed)
        setLimitOpen(true)
        return
      }

      if (!response.ok && data.status !== 'already_published') {
        throw new Error(data.error || 'Could not publish event')
      }

      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Publish failed')
    } finally {
      setLoading(null)
    }
  }

  async function unpublish() {
    setLoading('unpublish')
    setError(null)
    try {
      const response = await fetch(`/api/events/${eventId}/unpublish`, { method: 'POST' })
      const data = (await response.json()) as { error?: string }
      if (!response.ok) {
        throw new Error(data.error || 'Could not unpublish event')
      }
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unpublish failed')
    } finally {
      setLoading(null)
    }
  }

  async function remove() {
    if (!window.confirm('Delete this event? PAYG refunds apply only within 24 hours before start.')) {
      return
    }
    setLoading('delete')
    setError(null)
    try {
      const response = await fetch(`/api/events/${eventId}`, { method: 'DELETE' })
      const data = (await response.json()) as { error?: string }
      if (!response.ok) {
        throw new Error(data.error || 'Could not delete event')
      }
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed')
    } finally {
      setLoading(null)
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {isPublished ? (
          <Button
            type="button"
            size="sm"
            variant="brand-outline"
            disabled={loading !== null}
            onClick={unpublish}
          >
            {loading === 'unpublish' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : null}
            Unpublish
          </Button>
        ) : (
          <Button
            type="button"
            size="sm"
            variant="brand"
            disabled={loading !== null}
            onClick={publish}
          >
            {loading === 'publish' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : null}
            Publish
          </Button>
        )}
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={loading !== null}
          onClick={remove}
        >
          {loading === 'delete' ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : null}
          Delete
        </Button>
      </div>
      {error ? (
        <p role="alert" className="text-xs text-red-300">
          {error}
        </p>
      ) : null}
      <PublishLimitDialog
        open={limitOpen}
        onOpenChange={setLimitOpen}
        eventId={eventId}
        freeUsed={freeUsed}
      />
    </div>
  )
}
