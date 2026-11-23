'use client'

import { useState, useTransition } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { setVenueVerificationNote, setVenueVerified } from './actions'

export function VenueApprovalButton({
  venueId,
  verified,
  note = null,
  showNoteField = false,
}: {
  venueId: string
  verified: boolean
  note?: string | null
  showNoteField?: boolean
}) {
  const [error, setError] = useState<string | null>(null)
  const [draftNote, setDraftNote] = useState(note ?? '')
  const [pending, startTransition] = useTransition()

  function onToggle() {
    setError(null)
    if (verified) {
      const ok = window.confirm(
        'Revoke this venue? It will leave the public directory until approved again.'
      )
      if (!ok) return
    }
    startTransition(async () => {
      const result = await setVenueVerified(
        venueId,
        !verified,
        verified ? draftNote : null
      )
      if (result.error) setError(result.error)
    })
  }

  function onSaveNote() {
    setError(null)
    startTransition(async () => {
      const result = await setVenueVerificationNote(venueId, draftNote)
      if (result.error) setError(result.error)
    })
  }

  return (
    <div className="flex flex-col items-stretch gap-2 sm:items-start">
      {showNoteField && !verified ? (
        <Textarea
          value={draftNote}
          onChange={(event) => setDraftNote(event.target.value)}
          placeholder="Optional note for the venue owner"
          rows={2}
          className="min-w-[12rem] max-w-xs text-sm"
          disabled={pending}
        />
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant={verified ? 'brand-outline' : 'brand'}
          disabled={pending}
          onClick={onToggle}
        >
          {pending ? 'Saving...' : verified ? 'Revoke' : 'Approve'}
        </Button>
        {showNoteField && !verified ? (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={pending}
            onClick={onSaveNote}
          >
            Save note
          </Button>
        ) : null}
      </div>
      {error ? <p className="max-w-56 text-xs text-red-600">{error}</p> : null}
    </div>
  )
}
