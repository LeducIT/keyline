import type { events } from '../shared'
import { hex } from './auth'

export interface Hook {
  id: string
  url: string
  secret: string | null
  events: string
}
export async function deliver(hook: Hook, event: string, data: unknown) {
  const body = JSON.stringify({ id: crypto.randomUUID(), event, data })
  const headers = new Headers({ 'Content-Type': 'application/json' })
  if (hook.secret) {
    const encode = new TextEncoder()
    const key = await crypto.subtle.importKey(
      'raw',
      encode.encode(hook.secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign'],
    )
    headers.set(
      'X-Keyline-Signature',
      'sha256=' + hex(await crypto.subtle.sign('HMAC', key, encode.encode(body))),
    )
  }
  const response = await fetch(hook.url, {
    method: 'POST',
    headers,
    body,
    redirect: 'manual',
    signal: AbortSignal.timeout(8000),
  })
  await response.body?.cancel()
  if (!response.ok) throw new Error('Delivery failed')
}
export async function broadcast(db: D1Database, event: (typeof events)[number], data: unknown) {
  const { results } = await db
    .prepare('SELECT * FROM webhooks WHERE EXISTS (SELECT 1 FROM json_each(events) WHERE value=?)')
    .bind(event)
    .all<Hook>()
  await Promise.all(
    results.map((h) =>
      deliver(h, event, data).catch(() => console.warn('Webhook delivery failed', h.id)),
    ),
  )
}
