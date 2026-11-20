'use client'

import type { ComponentPropsWithoutRef, MouseEvent, ReactNode } from 'react'
import type { EventClickAction } from '@/lib/event-analytics'
import { recordEventClick } from '@/lib/record-event-click'

type TrackedExternalLinkProps = Omit<ComponentPropsWithoutRef<'a'>, 'href' | 'onClick'> & {
  href: string
  eventId: string
  action: EventClickAction
  children: ReactNode
}

export function TrackedExternalLink({
  href,
  eventId,
  action,
  children,
  ...rest
}: TrackedExternalLinkProps) {
  function handleClick(_event: MouseEvent<HTMLAnchorElement>) {
    void recordEventClick(eventId, action)
  }

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={handleClick}
      {...rest}
    >
      {children}
    </a>
  )
}
