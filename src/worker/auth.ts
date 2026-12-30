import { createRemoteJWKSet, jwtVerify } from 'jose'
import { HTTPException } from 'hono/http-exception'
import { scopes, type Scope } from '../shared'

export interface Bindings {
  DB: D1Database
  FILES: R2Bucket
  CF_ACCESS_TEAM_DOMAIN?: string
  CF_ACCESS_AUD?: string
  DEV_AUTH?: string
  DEV_EMAIL?: string
}
export interface Actor {
  name: string
  scope: Scope
}
export type Env = { Bindings: Bindings; Variables: { actor: Actor } }
export const hex = (data: ArrayBuffer) =>
  Array.from(new Uint8Array(data), (b) => b.toString(16).padStart(2, '0')).join('')
export async function digest(token: string) {
  return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token)))
}
export function authorize(actor: Actor, scope: Scope) {
  if (scopes.indexOf(actor.scope) < scopes.indexOf(scope))
    throw new HTTPException(403, { message: 'Insufficient scope' })
}
let keys: ReturnType<typeof createRemoteJWKSet> | undefined
let issuer = ''
export async function authenticate(req: Request, env: Bindings): Promise<Actor> {
  const url = new URL(req.url)
  const origin = req.headers.get('origin')
  if (origin && origin !== url.origin) throw new HTTPException(403, { message: 'Foreign origin' })
  const auth = req.headers.get('authorization')
  const denied = new HTTPException(401, { message: 'Authentication required' })
  if (auth !== null) {
    const token = /^Bearer (\S+)$/i.exec(auth)?.[1]
    if (!token) throw denied
    const actor = await env.DB.prepare('SELECT name,scope FROM tokens WHERE hash=?')
      .bind(await digest(token))
      .first<Actor>()
    if (!actor) throw denied
    return actor
  }
  if (url.pathname === '/mcp') throw denied
  const { CF_ACCESS_TEAM_DOMAIN: domain, CF_ACCESS_AUD: aud } = env
  if (domain || aud) {
    const jwt = req.headers.get('Cf-Access-Jwt-Assertion')
    if (!jwt || !domain || !aud) throw denied
    try {
      if (!keys || issuer !== 'https://' + domain) {
        issuer = 'https://' + domain
        keys = createRemoteJWKSet(new URL(issuer + '/cdn-cgi/access/certs'))
      }
      const { payload } = await jwtVerify(jwt, keys, {
        issuer,
        audience: aud,
        algorithms: ['RS256'],
        requiredClaims: ['exp', 'email'],
      })
      if (typeof payload.email === 'string' && payload.email)
        return { name: payload.email, scope: 'admin' }
    } catch {
      throw denied
    }
  } else if (env.DEV_AUTH === 'true' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
    return {
      name: req.headers.get('Cf-Access-Authenticated-User-Email') || env.DEV_EMAIL || 'Local developer',
      scope: 'admin',
    }
  }
  throw denied
}
