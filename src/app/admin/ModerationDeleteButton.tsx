'use client'

import { useState, useTransition } from 'react'
import { Button } from '@/components/ui/button'
import { deleteLiveUpdate, deleteVenueReview } from './actions'

export function ModerationDeleteButton({
  kind,
  id,
}: {
  kind: 'review' | 'live_update'
  id: string
}) {
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  function onClick() {
    const ok = window.confirm(
      kind === 'review' ? 'Delete this review?' : 'Delete this live update?'
    )
    if (!ok) return

    setError(null)
    startTransition(async () => {
      const result =
        kind === 'review' ? await deleteVenueReview(id) : await deleteLiveUpdate(id)
      if (result.error) setError(result.error)
    })
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <Button type="button" size="sm" variant="brand-outline" disabled={pending} onClick={onClick}>
        {pending ? 'Deleting...' : 'Delete'}
      </Button>
      {error ? <p className="max-w-48 text-xs text-red-600">{error}</p> : null}
    </div>
  )
}
