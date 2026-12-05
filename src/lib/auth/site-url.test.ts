import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { getAuthRedirectOrigin } from './site-url.ts'

const originalAppUrl = process.env.NEXT_PUBLIC_APP_URL
const originalNodeEnv = process.env.NODE_ENV

function restoreEnv() {
  if (originalAppUrl === undefined) {
    delete process.env.NEXT_PUBLIC_APP_URL
  } else {
    process.env.NEXT_PUBLIC_APP_URL = originalAppUrl
  }
  process.env.NODE_ENV = originalNodeEnv
}

describe('getAuthRedirectOrigin', () => {
  afterEach(() => {
    restoreEnv()
  })

  it('uses NEXT_PUBLIC_APP_URL when set', () => {
    process.env.NEXT_PUBLIC_APP_URL = 'https://irishnightlife.ie/'
    assert.equal(
      getAuthRedirectOrigin('https://evil.example/auth'),
      'https://irishnightlife.ie'
    )
  })

  it('ignores forwarded-host style request URLs when app URL is configured', () => {
    process.env.NEXT_PUBLIC_APP_URL = 'https://irishnightlife.ie'
    assert.equal(
      getAuthRedirectOrigin('https://attacker.tld/api/auth/signup'),
      'https://irishnightlife.ie'
    )
  })

  it('allows localhost request origin when app URL is missing', () => {
    delete process.env.NEXT_PUBLIC_APP_URL
    process.env.NODE_ENV = 'development'
    assert.equal(
      getAuthRedirectOrigin('http://localhost:3000/api/auth/signup'),
      'http://localhost:3000'
    )
  })

  it('does not trust non-local request host in production without app URL', () => {
    delete process.env.NEXT_PUBLIC_APP_URL
    process.env.NODE_ENV = 'production'
    assert.throws(
      () => getAuthRedirectOrigin('https://attacker.tld/api/auth/signup'),
      /NEXT_PUBLIC_APP_URL/
    )
  })
})