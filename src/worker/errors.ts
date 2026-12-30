import { HTTPException } from 'hono/http-exception'
import { ZodError } from 'zod'
export function failure(e: unknown): HTTPException {
  if (e instanceof HTTPException) return e
  if (e instanceof ZodError)
    return new HTTPException(400, {
      message: e.issues.map((i) => [i.path.join('.'), i.message].join(' ')).join(', '),
    })
  if (e instanceof SyntaxError) return new HTTPException(400, { message: 'Invalid JSON' })
  if (e instanceof Error && /constraint|invalid label selection|cyclic parent/i.test(e.message)) {
    return new HTTPException(409, {
      message: 'Conflict, invalid relation, label selection or parent cycle',
    })
  }
  console.error('Unexpected Worker failure', e instanceof Error ? e.name : 'unknown')
  return new HTTPException(500, { message: 'Internal error' })
}
