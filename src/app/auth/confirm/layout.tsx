import type { Metadata } from 'next'
import type { ReactNode } from 'react'

export const metadata: Metadata = {
  robots: { index: false },
}

export default function ConfirmLayout({ children }: { children: ReactNode }) {
  return children
}
