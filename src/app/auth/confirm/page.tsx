'use client'

import { Suspense, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import type { EmailOtpType } from '@supabase/supabase-js'
import { BrandLogo } from '@/components/brand/BrandLogo'
import { ensurePendingVenueForUser } from '@/lib/auth/pending-venue'
import { pathAfterSignIn, safeNextPath } from '@/lib/auth/redirect'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

const OTP_TYPES = new Set<EmailOtpType>([
  'signup',
  'invite',
  'magiclink',
  'recovery',
  'email_change',
  'email',
])

function parseOtpType(value: string | null): EmailOtpType | null {
  if (!value || !OTP_TYPES.has(value as EmailOtpType)) return null
  return value as EmailOtpType
}

export default function ConfirmPage() {
  return (
    <Suspense>
      <ConfirmForm />
    </Suspense>
  )
}

function ConfirmForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const code = searchParams.get('code')
  const tokenHash = searchParams.get('token_hash')
  const type = parseOtpType(searchParams.get('type'))
  const providerError = searchParams.get('error_description') || searchParams.get('error')
  const nextPath = safeNextPath(
    searchParams.get('next'),
    type === 'recovery' ? '/auth/reset-password' : '/'
  )
  const isRecovery = type === 'recovery' || nextPath.startsWith('/auth/reset-password')
  // Default Supabase emails redirect here with ?code=... (PKCE).
  // Custom templates use ?token_hash=...&type=...
  const canContinue = Boolean(code || (tokenHash && type))

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(() => {
    if (providerError) return providerError
    if (!canContinue) {
      return 'This confirmation link is missing required details. Request a new email.'
    }
    return null
  })

  const title = isRecovery
    ? 'Reset your password'
    : type === 'email_change'
      ? 'Confirm your new email'
      : 'Confirm your email'

  const body = isRecovery
    ? 'Click below to continue and choose a new password.'
    : 'Click below to confirm. This extra step stops email scanners from using the link first.'

  const handleContinue = async () => {
    if (!canContinue) return
    setLoading(true)
    setError(null)

    try {
      const supabase = createClient()

      if (code) {
        const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code)
        if (exchangeError) {
          const msg = exchangeError.message
          if (/code verifier|pkce/i.test(msg)) {
            throw new Error(
              isRecovery
                ? 'This reset link must be opened in the same browser where you requested it, or request a new one after the project email templates use token_hash (see supabase/email-templates).'
                : 'This confirmation link must be opened in the same browser where you signed up, or request a new email after the project email templates use token_hash (see supabase/email-templates).'
            )
          }
          throw new Error(msg)
        }
      } else if (tokenHash && type) {
        const { error: verifyError } = await supabase.auth.verifyOtp({
          token_hash: tokenHash,
          type,
        })
        if (verifyError) throw new Error(verifyError.message)
      } else {
        throw new Error('This confirmation link is missing required details. Request a new email.')
      }

      if (isRecovery) {
        router.push('/auth/reset-password')
        router.refresh()
        return
      }

      await ensurePendingVenueForUser(supabase)

      const {
        data: { user },
      } = await supabase.auth.getUser()
      const { data: profile } = user
        ? await supabase.from('users').select('role').eq('id', user.id).maybeSingle()
        : { data: null }

      router.push(pathAfterSignIn(profile?.role, nextPath))
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Confirmation failed. Request a new email.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center px-4 py-12 bg-gradient-to-br from-night via-night-soft to-forest">
      <Card className="w-full max-w-md bg-card border-border shadow-2xl shadow-hotpink/10">
        <CardHeader className="text-center">
          <div className="flex justify-center mb-4">
            <BrandLogo className="h-16" />
          </div>
          <CardTitle className="text-2xl text-foreground">{title}</CardTitle>
          <p className="text-muted-foreground">{body}</p>
        </CardHeader>
        <CardContent className="space-y-4">
          {error && (
            <div className="p-4 bg-destructive/10 border border-destructive/40 rounded-lg">
              <p className="text-destructive text-sm">{error}</p>
            </div>
          )}

          {canContinue ? (
            <Button
              type="button"
              variant="brand"
              className="w-full py-6"
              size="lg"
              disabled={loading}
              onClick={handleContinue}
            >
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Continuing...
                </>
              ) : isRecovery ? (
                'Continue to reset password'
              ) : (
                'Confirm and continue'
              )}
            </Button>
          ) : null}

          <div className="text-center text-sm text-muted-foreground">
            <Link href="/auth/login" className="text-primary hover:underline font-medium">
              Back to sign in
            </Link>
            {' · '}
            <Link href="/auth/forgot-password" className="text-primary hover:underline font-medium">
              Request a new link
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
