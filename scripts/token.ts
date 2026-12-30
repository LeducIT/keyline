import { execFileSync } from 'node:child_process'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { scopes } from '../src/shared'

const args = process.argv.slice(2)
const scope = scopes.find((s) => s === args[0])
if (!scope || args.slice(1).some((arg) => arg !== '--remote'))
  throw Error('Usage: npm run token -- <read|write|admin> [--remote]')
const token = 'kl_' + randomBytes(32).toString('hex')
const hash = createHash('sha256').update(token).digest('hex')
const command = `INSERT INTO tokens (id,name,hash,scope,created_at) VALUES ('${randomUUID()}','CLI ${scope}','${hash}','${scope}','${new Date().toISOString()}')`
execFileSync(
  'wrangler',
  ['d1', 'execute', 'DB', args.includes('--remote') ? '--remote' : '--local', '--command', command],
  { stdio: ['ignore', 'ignore', 'inherit'] },
)
process.stdout.write(token + '\n')
