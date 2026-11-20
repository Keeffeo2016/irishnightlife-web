import { ChevronDown } from 'lucide-react'
import {
  getVenueFaqItems,
  VENUE_FAQ_HEADING,
  VENUE_FAQ_SUBTITLE,
} from '@/content/venues/faq'

export function VenueFaq() {
  const items = getVenueFaqItems()

  return (
    <section id="faq" className="scroll-mt-24 bg-card py-16" aria-labelledby="venue-faq-heading">
      <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
        <h2
          id="venue-faq-heading"
          className="mb-3 text-center text-3xl font-bold text-foreground"
        >
          {VENUE_FAQ_HEADING}
        </h2>
        <p className="mb-10 text-center text-muted-foreground">{VENUE_FAQ_SUBTITLE}</p>
        <div className="divide-y divide-border border-y border-border">
          {items.map((item) => (
            <details key={item.id} className="group py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-left font-semibold text-foreground marker:content-none [&::-webkit-details-marker]:hidden">
                <span>{item.question}</span>
                <ChevronDown
                  aria-hidden
                  className="h-5 w-5 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180"
                />
              </summary>
              <p className="mt-3 pr-8 text-muted-foreground leading-relaxed">{item.answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  )
}
