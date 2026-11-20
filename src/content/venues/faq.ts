import {
  FREE_EVENTS_PER_MONTH,
  PAYG_PRICE_EUR,
  UNLIMITED_PRICE_EUR,
} from '@/lib/billing'
import { LEGAL_CONTROLLER } from '@/content/legal/types'

export type VenueFaqItem = {
  id: string
  question: string
  answer: string
}

export const VENUE_FAQ_HEADING = 'Venue FAQ'
export const VENUE_FAQ_SUBTITLE =
  'Straight answers on listing, publishing, billing, and how people find your nights.'

export function getVenueFaqItems(): VenueFaqItem[] {
  return [
    {
      id: 'list',
      question: 'How do I list my venue?',
      answer:
        'Create a venue account, complete your profile (name, address, photos, and about), then wait for admin verification. Once verified, you can create drafts and publish events from your dashboard.',
    },
    {
      id: 'free',
      question: 'Is it free to list?',
      answer: `Yes. Your venue profile is free, and you get ${FREE_EVENTS_PER_MONTH} published events each calendar month. Drafts never count toward that limit.`,
    },
    {
      id: 'after-free',
      question: `What happens after ${FREE_EVENTS_PER_MONTH} free publishes?`,
      answer: `You can pay as you go at €${PAYG_PRICE_EUR} per extra published event, or subscribe to Unlimited at €${UNLIMITED_PRICE_EUR}/month for unlimited publishes. Nothing is charged until you confirm checkout.`,
    },
    {
      id: 'drafts',
      question: 'Do drafts cost anything?',
      answer:
        'No. You can create and edit drafts freely. Only publishing a live event uses a free slot or triggers pay-as-you-go / Unlimited.',
    },
    {
      id: 'refund',
      question: 'Can I get a refund on a pay-as-you-go publish?',
      answer:
        'Yes. If you unpublish or delete a PAYG event within 24 hours of payment and before the event start time, the charge is refunded automatically.',
    },
    {
      id: 'cant-publish',
      question: 'Why can’t I publish?',
      answer:
        'Most often the venue is still awaiting verification, you’ve used this month’s free publishes, or an Unlimited subscription is past due. Check Dashboard → Billing for your quota and plan status.',
    },
    {
      id: 'reschedule',
      question: 'Can I change the date after publishing?',
      answer:
        'On Free and pay-as-you-go listings, date and time stay locked after publish. Unlimited can reschedule from the event editor.',
    },
    {
      id: 'analytics',
      question: 'What do Views, Saves, and Clicks mean?',
      answer:
        'Views are visits to your event page. Saves are how many people favourited the event. Clicks count ticket-link taps when you have a ticket URL, otherwise directions taps — a simple reach → interest → intent read.',
    },
    {
      id: 'discovery',
      question: 'How do people find my venue and events?',
      answer:
        'Listings appear in the events feed, venue directory, map, and can surface in the Tonight Planner when they match what people are looking for.',
    },
    {
      id: 'contact',
      question: 'Who do I contact for help or Enterprise?',
      answer: `Email ${LEGAL_CONTROLLER.email}. For multi-venue Enterprise plans, use the same address and mention Enterprise.`,
    },
  ]
}
