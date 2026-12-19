import { useState, type FormEvent } from 'react'
import { Pencil, Send, Trash2 } from 'lucide-react'
import { resources, scopes, events, type Resource, type Entry } from '../shared'
import { api, choices, Close, CopyButton, message, Modal, options, useWorkspace } from './common'
const titles = {
  teams: 'Teams',
  members: 'Members',
  projects: 'Projects',
  label_groups: 'Label groups',
  labels: 'Labels',
  tokens: 'API tokens',
  webhooks: 'Webhooks',
}

function Manager({ kind }: { kind: Resource }) {
  const { catalog: c, reload, notify } = useWorkspace()
  const [edit, setEdit] = useState<Entry>(),
    [token, setToken] = useState(''),
    [busy, setBusy] = useState(false)
  const [team, setTeam] = useState('')
  function select(entry?: Entry) {
    setEdit(entry)
    setTeam(entry?.team_id || '')
  }
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget,
      fields = new FormData(form)
    const data: Record<string, unknown> = Object.fromEntries(fields)
    for (const k of ['team_id', 'group_id', 'email', 'lead_id']) if (data[k] === '') data[k] = null
    if (edit && (kind === 'labels' || kind === 'label_groups')) {
      data.team_id = edit.team_id || null
      if (kind === 'labels') data.group_id = edit.group_id || null
    }
    if (kind === 'webhooks') {
      data.events = fields.getAll('events')
      if (!data.secret) delete data.secret
    }
    setBusy(true)
    try {
      const result = await api<{ token?: string }>(
        kind + (edit ? '/' + edit.id : ''),
        edit ? 'PUT' : 'POST',
        data,
      )
      setToken(result.token || '')
      select()
      form.reset()
      await reload()
    } catch (err) {
      notify(message(err))
    } finally {
      setBusy(false)
    }
  }
  async function remove(row: Entry) {
    if (
      !confirm(
        (kind === 'tokens' ? 'Revoke token ' : 'Delete ') +
          (row.name || row.url) +
          '?' +
          (kind === 'label_groups' ? ' This also deletes its labels.' : ''),
      )
    )
      return
    try {
      await api(kind + '/' + row.id, 'DELETE')
      select()
      await reload()
    } catch (e) {
      notify(message(e))
    }
  }
  return (
    <div className="manager">
      <h2>{titles[kind]}</h2>
      {kind === 'members' && (
        <p>
          Members can be assigned work. Configure sign-in permissions separately in Cloudflare Access.
        </p>
      )}
      {kind === 'label_groups' && (
        <p>Choose whether issues can have one or several labels from this group.</p>
      )}
      {kind === 'tokens' && (
        <p>Write includes read access. Admin also manages settings, imports and deletions.</p>
      )}
      <form key={edit?.id || 'new'} onSubmit={save}>
        <div className="fields">
          {kind === 'teams' && (
            <label>
              Prefix
              <input
                name="id"
                placeholder="ENG"
                pattern="[A-Z]{3}"
                required
                readOnly={!!edit}
                defaultValue={edit?.id}
                maxLength={3}
              />
            </label>
          )}
          {kind !== 'webhooks' && (
            <label>
              Name
              <input name="name" required defaultValue={edit?.name} />
            </label>
          )}
          {kind === 'members' && (
            <label>
              Email
              <input name="email" type="email" defaultValue={edit?.email || ''} />
            </label>
          )}
          {kind === 'projects' && (
            <>
              <label>
                Status
                <input name="status" required defaultValue={edit?.status || 'Planned'} />
              </label>
              <label>
                Lead
                <select name="lead_id" defaultValue={edit?.lead_id || ''}>
                  <option value="">No lead</option>
                  {options(c.members)}
                </select>
              </label>
              <label>
                Description
                <textarea name="description" defaultValue={edit?.description} />
              </label>
            </>
          )}
          {(kind === 'labels' || kind === 'label_groups') && (
            <label>
              Scope
              <select
                name="team_id"
                disabled={!!edit}
                value={team}
                onChange={(e) => setTeam(e.target.value)}
              >
                <option value="">Workspace</option>
                {options(c.teams.filter((t) => !edit || t.id === team))}
              </select>
            </label>
          )}
          {kind === 'label_groups' && (
            <label>
              Selection
              <select name="selection" defaultValue={edit?.selection || 'single'}>
                {choices(edit ? [edit.selection!] : ['single', 'multiple'])}
              </select>
            </label>
          )}
          {kind === 'labels' && (
            <>
              <label>
                Group
                <select key={team} disabled={!!edit} name="group_id" defaultValue={edit?.group_id || ''}>
                  <option value="">No group</option>
                  {options(c.label_groups.filter((g) => (g.team_id || '') === team))}
                </select>
              </label>
              <label>
                Color
                <input type="color" name="color" defaultValue={edit?.color || '#5e6ad2'} />
              </label>
            </>
          )}
          {kind === 'tokens' && (
            <label>
              Scope<select name="scope">{choices(scopes)}</select>
            </label>
          )}
          {kind === 'webhooks' && (
            <>
              <label>
                Endpoint
                <input type="url" name="url" required placeholder="https://" defaultValue={edit?.url} />
              </label>
              <label>
                Signing secret
                <input
                  autoComplete="new-password"
                  type="password"
                  name="secret"
                  placeholder={edit ? 'Leave blank to keep' : 'Optional'}
                />
              </label>
              {events.map((evt) => (
                <label className="event" key={evt}>
                  <input
                    type="checkbox"
                    name="events"
                    value={evt}
                    defaultChecked={edit ? edit.events?.includes(evt) : true}
                  />
                  {evt}
                </label>
              ))}
            </>
          )}
        </div>
        <footer>
          {edit && (
            <button type="button" onClick={() => select()}>
              Cancel
            </button>
          )}
          <button disabled={busy} className="primary">
            {edit ? 'Save' : 'Create'}
          </button>
        </footer>
      </form>
      {token && (
        <div className="token">
          Copy now. This token is shown only once.<code>{token}</code>
          <CopyButton text={token} />
        </div>
      )}
      {c[kind].map((row) => (
        <div key={row.id} className="entry">
          <div>
            {row.color && <i style={{ background: row.color }} />}
            {row.name || row.url}
            <small>
              {kind === 'teams'
                ? row.id
                : row.email ||
                  row.scope ||
                  row.status ||
                  row.events?.join(', ') ||
                  row.team_id ||
                  'Workspace'}
            </small>
          </div>
          {kind === 'webhooks' && (
            <button
              title="Send test"
              onClick={() =>
                api(kind + '/' + row.id + '/test', 'POST').then(
                  () => notify('Test delivered'),
                  (err) => notify(message(err)),
                )
              }
            >
              <Send size={14} />
            </button>
          )}
          {kind !== 'tokens' && (
            <button title="Edit" onClick={() => select(row)}>
              <Pencil size={14} />
            </button>
          )}
          <button title={kind === 'tokens' ? 'Revoke' : 'Delete'} onClick={() => remove(row)}>
            <Trash2 size={14} />
          </button>
        </div>
      ))}
    </div>
  )
}
export function Settings({ initial, close }: { initial: Resource; close: () => void }) {
  const [kind, setKind] = useState(initial)
  return (
    <Modal label="Settings" kind="settings" close={close}>
      <div className="modalHead">
        Settings
        <Close close={close} />
      </div>
      <div className="settingsBody">
        <nav>
          {resources.map((k) => (
            <button key={k} className={kind === k ? 'active' : ''} onClick={() => setKind(k)}>
              {titles[k]}
            </button>
          ))}
        </nav>
        <Manager kind={kind} key={kind} />
      </div>
    </Modal>
  )
}
