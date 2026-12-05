'use client'

import { Suspense, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { Mail, Loader2 } from 'lucide-react'
import { BrandLogo } from '@/components/brand/BrandLogo'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

export default function ForgotPasswordPage() {
  return (
    <Suspense>
      <ForgotPasswordForm />
    </Suspense>
  )
}

function ForgotPasswordForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const prefilled = (searchParams.get('email') || '').trim()
  const sentFromUrl = searchParams.get('sent') === '1'

  const [email, setEmail] = useState(prefilled)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)

    try {
      const trimmed = email.trim()
      if (!trimmed.includes('@')) {
        throw new Error('Enter a valid email address.')
      }

      // Password reset is client-only (no /api/auth/forgot-password); redirect via /auth/confirm.
      // Prefer token_hash email templates (supabase/email-templates) so the
      // link works in any browser. Client reset still helps if templates still use PKCE.
      const supabase = createClient()
      const redirectTo = `${window.location.origin}/auth/confirm?type=recovery&next=${encodeURIComponent('/auth/reset-password')}`
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(trimmed, {
        redirectTo,
      })

      if (resetError) {
        throw new Error(resetError.message)
      }

      const params = new URLSearchParams({ sent: '1', email: trimmed })
      router.replace(`/auth/forgot-password?${params.toString()}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred')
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
          <CardTitle className="text-2xl text-foreground">Reset your password</CardTitle>
          <p className="text-muted-foreground">
            Enter your email and we&apos;ll send a reset link
          </p>
        </CardHeader>
        <CardContent>
          {error && (
            <div className="mb-4 p-4 bg-destructive/10 border border-destructive/40 rounded-lg">
              <p className="text-destructive text-sm">{error}</p>
            </div>
          )}

          {sentFromUrl && (
            <div className="mb-4 p-4 bg-primary/10 border border-primary/30 rounded-lg">
              <p className="text-foreground text-sm">
                If an account exists for that email, we sent a reset link. Check your inbox
                (and spam folder).
              </p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="forgot-email" className="text-sm text-foreground/90 mb-1 block font-medium">
                Email
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" aria-hidden="true" />
                <Input
                  id="forgot-email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  className="pl-10 bg-card border-border text-foreground"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
            </div>
            <Button
              type="submit"
              variant="brand"
              className="w-full py-6"
              size="lg"
              disabled={loading}
            >
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Sending...
                </>
              ) : sentFromUrl ? (
                'Send again'
              ) : (
                'Send reset link'
              )}
            </Button>
          </form>

          <div className="mt-6 text-center text-sm text-muted-foreground">
            Remember your password?{' '}
            <Link href="/auth/login" className="text-primary hover:underline font-medium">
              Sign in
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
