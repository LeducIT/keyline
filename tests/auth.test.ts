import { it, expect, vi } from 'vitest'
import { exportJWK, generateKeyPair, SignJWT } from 'jose'
import { authenticate, type Bindings } from '../src/worker/auth'

it('requires a valid Access signature, issuer, expiration and audience with no email fallback', async () => {
  const { privateKey, publicKey } = await generateKeyPair('RS256')
  const domain = 'example.org',
    aud = crypto.randomUUID(),
    email = crypto.randomUUID()
  const env = { CF_ACCESS_TEAM_DOMAIN: domain, CF_ACCESS_AUD: aud, DEV_AUTH: 'true' } as Bindings
  const jwk = await exportJWK(publicKey)
  const fetcher = vi
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async () => Response.json({ keys: [{ ...jwk, kid: 'current', alg: 'RS256' }] }))
  function sign(audience: string, expiration = '1h', issuer = 'https://' + domain) {
    return new SignJWT({ email })
      .setProtectedHeader({ alg: 'RS256', kid: 'current' })
      .setAudience(audience)
      .setIssuer(issuer)
      .setExpirationTime(expiration)
      .sign(privateKey)
  }
  function request(jwt: string) {
    return authenticate(
      new Request('http://localhost/api/v1/me', {
        headers: { 'Cf-Access-Jwt-Assertion': jwt, 'Cf-Access-Authenticated-User-Email': email },
      }),
      env,
    )
  }
  try {
    await expect(request(await sign(aud))).resolves.toEqual({ name: email, scope: 'admin' })
    expect(String(fetcher.mock.calls[0][0])).toBe('https://' + domain + '/cdn-cgi/access/certs')
    for (const jwt of [
      '',
      await sign(crypto.randomUUID()),
      await sign(aud, '-1h'),
      await sign(aud, '1h', 'https://example.net'),
    ]) {
      await expect(request(jwt)).rejects.toMatchObject({ status: 401 })
    }
  } finally {
    fetcher.mockRestore()
  }
})
