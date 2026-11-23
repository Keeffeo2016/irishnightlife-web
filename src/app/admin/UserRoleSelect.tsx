'use client'

import { useState, useTransition } from 'react'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type { UserRole } from '@/types/database'
import { setUserRole } from './actions'

export function UserRoleSelect({
  userId,
  role,
  isSelf,
}: {
  userId: string
  role: UserRole
  isSelf: boolean
}) {
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  function onChange(next: string | null) {
    if (!next || next === role) return
    if (next !== 'consumer' && next !== 'venue_owner' && next !== 'admin') return

    if (isSelf && next !== 'admin') {
      setError('You cannot remove your own admin role.')
      return
    }

    const ok = window.confirm(`Change this user's role to ${label(next)}?`)
    if (!ok) return

    setError(null)
    startTransition(async () => {
      const result = await setUserRole(userId, next)
      if (result.error) setError(result.error)
    })
  }

  return (
    <div className="flex flex-col gap-1">
      <Select
        value={role}
        onValueChange={onChange}
        disabled={pending}
      >
        <SelectTrigger className="w-40 bg-card" aria-label="User role">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="consumer">Consumer</SelectItem>
          <SelectItem value="venue_owner">Venue owner</SelectItem>
          <SelectItem value="admin">Admin</SelectItem>
        </SelectContent>
      </Select>
      {error ? <p className="max-w-48 text-xs text-red-600">{error}</p> : null}
    </div>
  )
}

function label(role: UserRole) {
  switch (role) {
    case 'consumer':
      return 'consumer'
    case 'venue_owner':
      return 'venue owner'
    case 'admin':
      return 'admin'
    default: {
      const unexpected: never = role
      return unexpected
    }
  }
}
