import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { z } from 'zod'
import { resources } from '../shared'
import { authenticate, authorize, type Env } from './auth'
import { Store } from './store'
import { failure } from './errors'
import { mcp } from './mcp'

const app = new Hono<Env>()
app.onError((err, c) => {
  const { message, status } = failure(err)
  return c.json({ error: message }, status)
})
app.use('*', async (c, next) => {
  c.header('Cache-Control', 'private, no-store')
  c.set('actor', await authenticate(c.req.raw, c.env))
  await next()
})
app.all('/mcp', (c) => mcp(c.req.raw, new Store(c)))

const api = app.basePath('/api/v1')
api.get('/me', (c) => c.json(c.get('actor')))
api.get('/issues', async (c) => c.json(await new Store(c).issues(c.req.query())))
api.get('/issues/:key', async (c) => c.json(await new Store(c).detail(c.req.param('key'))))
api.post('/issues', async (c) => c.json(await new Store(c).saveIssue(await c.req.json()), 201))
api.patch('/issues/:key', async (c) =>
  c.json(await new Store(c).saveIssue(await c.req.json(), c.req.param('key'))),
)
api.delete('/issues/:key', async (c) => c.json(await new Store(c).deleteIssue(c.req.param('key'))))
api.post('/issues/:key/comments', async (c) =>
  c.json(await new Store(c).comment(c.req.param('key'), await c.req.json()), 201),
)
api.patch('/issues/:key/comments/:id', async (c) =>
  c.json(await new Store(c).comment(c.req.param('key'), await c.req.json(), c.req.param('id'))),
)
api.post('/issues/:key/links', async (c) =>
  c.json(await new Store(c).link(c.req.param('key'), await c.req.json()), 201),
)
api.delete('/issues/:key/links/:id', async (c) =>
  c.json(await new Store(c).unlink(c.req.param('key'), c.req.param('id'))),
)

const maxBytes = 10 * 1024 * 1024
api.post(
  '/attachments',
  bodyLimit({
    maxSize: maxBytes + 65536,
    onError: (c) => c.json({ error: 'Upload exceeds 10 MiB' }, 413),
  }),
  async (c) => {
    authorize(c.get('actor'), 'write')
    const file = (await c.req.formData()).get('file')
    if (!file || typeof file === 'string' || !file.size || file.size > maxBytes)
      return c.json({ error: 'Expected a file of up to 10 MiB' }, 400)
    const id = crypto.randomUUID()
    const name = file.name.slice(0, 255)
    const type = /^image\/(png|jpeg|gif|webp|avif)$/.test(file.type)
      ? file.type
      : 'application/octet-stream'
    await c.env.FILES.put(id, file.stream())
    try {
      await c.env.DB.prepare('INSERT INTO attachments VALUES (?,?,?,?)')
        .bind(id, name, type, file.size)
        .run()
    } catch (err) {
      await c.env.FILES.delete(id)
      throw err
    }
    return c.json({ id, name, url: '/api/v1/attachments/' + id, type }, 201)
  },
)
api.get('/attachments/:id', async (c) => {
  const id = c.req.param('id')
  const row = await c.env.DB.prepare('SELECT * FROM attachments WHERE id=?')
    .bind(id)
    .first<{ name: string; type: string }>()
  const obj = row && (await c.env.FILES.get(id))
  if (!obj || !row) return c.json({ error: 'Attachment not found' }, 404)
  return new Response(obj.body, {
    headers: {
      'Content-Type': row.type,
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Cache-Control': 'private, no-store',
      'Content-Disposition':
        (row.type.startsWith('image/') ? 'inline' : 'attachment') +
        "; filename*=UTF-8''" +
        encodeURIComponent(row.name),
    },
  })
})
const resource = z.enum(resources)
api.post('/webhooks/:id/test', async (c) => c.json(await new Store(c).testHook(c.req.param('id'))))
api.get('/:kind', async (c) => c.json(await new Store(c).list(resource.parse(c.req.param('kind')))))
api.post('/:kind', async (c) =>
  c.json(await new Store(c).save(resource.parse(c.req.param('kind')), await c.req.json()), 201),
)
api.put('/:kind/:id', async (c) =>
  c.json(
    await new Store(c).save(resource.parse(c.req.param('kind')), await c.req.json(), c.req.param('id')),
  ),
)
api.delete('/:kind/:id', async (c) =>
  c.json(await new Store(c).remove(resource.parse(c.req.param('kind')), c.req.param('id'))),
)
export default app
