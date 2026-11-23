'use client'

import { useState, useTransition } from 'react'
import { Button } from '@/components/ui/button'
import { setEventPublished } from './actions'

export function EventPublishButton({
  eventId,
  published,
  canRepublish,
}: {
  eventId: string
  published: boolean
  canRepublish: boolean
}) {
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  function onClick() {
    setError(null)
    if (published) {
      const ok = window.confirm('Unpublish this event? It will leave the public site.')
      if (!ok) return
    } else if (!canRepublish) {
      setError('This draft was never billed — the venue owner must publish it.')
      return
    }

    startTransition(async () => {
      const result = await setEventPublished(eventId, !published)
      if (result.error) setError(result.error)
    })
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <Button
        type="button"
        size="sm"
        variant={published ? 'brand-outline' : 'brand'}
        disabled={pending || (!published && !canRepublish)}
        onClick={onClick}
      >
        {pending ? 'Saving...' : published ? 'Unpublish' : 'Republish'}
      </Button>
      {error ? <p className="max-w-48 text-xs text-red-600">{error}</p> : null}
    </div>
  )
}
