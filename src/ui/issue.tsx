import { useEffect, useRef, useState, type FormEvent } from 'react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { ArrowUp, GitBranch, GitPullRequest, Link2, Paperclip, Plus, Trash2 } from 'lucide-react'
import { priorities, statuses, type Detail, type Issue } from '../shared'
import {
  api,
  ApiError,
  Avatar,
  choices,
  Close,
  CopyButton,
  message,
  Modal,
  options,
  Status,
  useWorkspace,
  type Draft,
} from './common'

function Preview({ text }: { text: string }) {
  return (
    <div className="markdown">
      <Markdown
        remarkPlugins={[remarkGfm]}
        components={{
          img: ({ src, alt }) =>
            src?.startsWith('/api/v1/attachments/') ? (
              <img src={src} alt={alt} />
            ) : (
              <a href={src}>{alt || 'External image'}</a>
            ),
          a: ({ href, children }) => (
            <a target="_blank" rel="noopener noreferrer" href={href}>
              {children}
            </a>
          ),
        }}
      >
        {text}
      </Markdown>
    </div>
  )
}
function Editor({
  value,
  set,
  placeholder,
}: {
  value: string
  set: (v: string) => void
  placeholder: string
}) {
  const { notify } = useWorkspace()
  const [preview, setPreview] = useState(false),
    [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  async function upload(files: FileList) {
    if (!files.length || busy) return
    setBusy(true)
    let next = value
    try {
      for (const file of Array.from(files)) {
        const data = new FormData()
        data.append('file', file)
        const { name, url, type } = await api<{ name: string; url: string; type: string }>(
          'attachments',
          'POST',
          data,
        )
        next +=
          '\n' +
          (type.startsWith('image/') ? '!' : '') +
          '[' +
          name.replace(/[\[\]\\\r\n]/g, '') +
          '](' +
          url +
          ')\n'
        set(next)
      }
    } catch (e) {
      notify(message(e))
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }
  return (
    <div
      className="editor"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        void upload(e.dataTransfer.files)
      }}
      onPaste={(e) => {
        if (e.clipboardData.files.length) {
          e.preventDefault()
          void upload(e.clipboardData.files)
        }
      }}
    >
      {preview ? (
        <Preview text={value || 'Nothing to preview'} />
      ) : (
        <textarea
          aria-label={placeholder}
          placeholder={placeholder}
          value={value}
          disabled={busy}
          onChange={(e) => set(e.target.value)}
        />
      )}
      <div>
        <input
          hidden
          type="file"
          ref={input}
          multiple
          onChange={(e) => e.target.files && upload(e.target.files)}
        />
        <button
          className="icon"
          type="button"
          disabled={busy}
          title="Attach files"
          onClick={() => input.current?.click()}
        >
          <Paperclip size={15} />
        </button>
        <small>{busy ? 'Uploading…' : 'Markdown · Paste or drop files'}</small>
        <button type="button" onClick={() => setPreview(!preview)}>
          {preview ? 'Write' : 'Preview'}
        </button>
      </div>
    </div>
  )
}
function Related({ item, refresh }: { item: Detail; refresh: () => Promise<void> }) {
  const { open, create, notify } = useWorkspace()
  const [body, setBody] = useState(''),
    [edit, setEdit] = useState(''),
    [busy, setBusy] = useState(false)
  const path = 'issues/' + item.id
  async function change(endpoint: string, method: string, data?: unknown) {
    setBusy(true)
    try {
      await api(path + endpoint, method, data)
      await refresh()
      return true
    } catch (e) {
      notify(message(e))
      return false
    } finally {
      setBusy(false)
    }
  }
  async function link(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const data = new FormData(form)
    if (
      await change('/links', 'POST', {
        url: data.get('url'),
        title: data.get('title') || data.get('url'),
      })
    )
      form.reset()
  }
  return (
    <>
      <h3>
        Sub-issues <small>{item.children.length}</small>
        <button
          onClick={() =>
            create({
              team_id: item.team_id,
              parent_id: item.id,
              project_id: item.project_id,
              status: 'Todo',
              label_ids: [],
            })
          }
        >
          <Plus size={14} />
          Add sub-issue
        </button>
      </h3>
      {item.children.map((i) => (
        <button className="child" key={i.id} onClick={() => open(i.key)}>
          <Status value={i.status} />
          <code>{i.key}</code>
          {i.title}
        </button>
      ))}
      <h3>Links</h3>
      {item.links.map((l) => (
        <div key={l.id} className="link">
          {/\/pull\/\d+/.test(l.url) ? <GitPullRequest size={15} /> : <Link2 size={15} />}
          <a href={l.url} target="_blank" rel="noreferrer">
            {l.title}
          </a>
          <button title="Remove link" onClick={() => change('/links/' + l.id, 'DELETE')}>
            <Trash2 size={14} />
          </button>
        </div>
      ))}
      <form className="inline" onSubmit={link}>
        <input placeholder="Link title" name="title" />
        <input required name="url" type="url" placeholder="https://" />
        <button disabled={busy}>Add link</button>
      </form>
      <h3>
        Comments <small>{item.comments.length}</small>
      </h3>
      {item.comments.map((c) => (
        <article key={c.id}>
          <div>
            <Avatar name={c.author} />
            <b>{c.author}</b>
            <small>{new Date(c.created_at).toLocaleString()}</small>
            <button
              onClick={() => {
                setEdit(c.id)
                setBody(c.body)
              }}
            >
              Edit
            </button>
          </div>
          <Preview text={c.body} />
        </article>
      ))}
      <Editor value={body} set={setBody} placeholder="Write a comment…" />
      <footer>
        {edit && (
          <button
            onClick={() => {
              setEdit('')
              setBody('')
            }}
          >
            Cancel edit
          </button>
        )}
        <button
          disabled={!body.trim() || busy}
          className="primary"
          onClick={async () => {
            if (
              await change('/comments' + (edit ? '/' + edit : ''), edit ? 'PATCH' : 'POST', { body })
            ) {
              setBody('')
              setEdit('')
            }
          }}
        >
          <ArrowUp size={15} />
          {edit ? 'Save comment' : 'Comment'}
        </button>
      </footer>
    </>
  )
}
export function IssueDrawer({
  issueKey,
  initial,
  close,
}: {
  issueKey: string
  initial?: Draft
  close: () => void
}) {
  const { catalog: c, issues, reload, open, notify } = useWorkspace()
  const [item, setItem] = useState<Detail>(),
    [draft, setDraft] = useState<Draft>(initial || {}),
    [busy, setBusy] = useState(false),
    [editing, setEditing] = useState(!issueKey),
    [error, setError] = useState('')
  async function load() {
    try {
      setItem(await api<Detail>('issues/' + encodeURIComponent(issueKey)))
    } catch (e) {
      setError(
        e instanceof ApiError && e.status === 404 ? `Issue ${issueKey} was not found.` : message(e),
      )
    }
  }
  useEffect(() => {
    if (issueKey) void load()
  }, [issueKey])
  const data = { ...item, ...draft }
  function update(fields: Draft) {
    setDraft((prev) => ({ ...prev, ...fields }))
  }
  async function save(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    try {
      const saved = await api<Issue>(
        issueKey ? 'issues/' + item!.id : 'issues',
        issueKey ? 'PATCH' : 'POST',
        draft,
      )
      if (!issueKey) open(saved.key)
      else {
        await load()
        setDraft({})
        setEditing(false)
      }
      await reload()
    } catch (e) {
      notify(message(e))
    } finally {
      setBusy(false)
    }
  }
  const labels = c.labels.filter((l) => !l.team_id || l.team_id === data.team_id)
  const ids = data.label_ids || []
  return (
    <Modal label={issueKey || 'New issue'} kind="drawer" close={close}>
      <div className="modalHead">
        {issueKey ? (
          <>
            <code>{issueKey}</code>
            <CopyButton text={issueKey} />
          </>
        ) : (
          'New issue'
        )}
        <Close close={close} />
      </div>
      <div className="scroll">
        {error ? (
          <p role="alert">{error}</p>
        ) : issueKey && !item ? (
          <p>Loading…</p>
        ) : (
          <>
            {item?.parent_key && (
              <button onClick={() => open(item.parent_key!)}>Parent · {item.parent_key}</button>
            )}
            <form onSubmit={save}>
              {!issueKey && (
                <label>
                  Team
                  <select
                    value={data.team_id}
                    onChange={(e) => update({ team_id: e.target.value, label_ids: [] })}
                  >
                    {options(c.teams)}
                  </select>
                </label>
              )}
              <input
                className="title"
                autoFocus={!issueKey}
                required
                aria-label="Issue title"
                placeholder="Issue title"
                value={data.title || ''}
                onChange={(e) => update({ title: e.target.value })}
              />
              {editing ? (
                <Editor
                  value={data.description || ''}
                  set={(description) => update({ description })}
                  placeholder="Add a description…"
                />
              ) : (
                <>
                  <Preview text={data.description || ''} />
                  <button type="button" onClick={() => setEditing(true)}>
                    {data.description ? 'Edit description' : 'Add description'}
                  </button>
                </>
              )}
              <div className="fields">
                <label>
                  Status
                  <select
                    value={data.status}
                    onChange={(e) => update({ status: e.target.value as Issue['status'] })}
                  >
                    {choices(statuses)}
                  </select>
                </label>
                <label>
                  Priority
                  <select
                    value={data.priority}
                    onChange={(e) => update({ priority: e.target.value as Issue['priority'] })}
                  >
                    {choices(priorities)}
                  </select>
                </label>
                <label>
                  Assignee
                  <select
                    value={data.assignee_id || ''}
                    onChange={(e) => update({ assignee_id: e.target.value || null })}
                  >
                    <option value="">Unassigned</option>
                    {options(c.members)}
                  </select>
                </label>
                <label>
                  Project
                  <select
                    value={data.project_id || ''}
                    onChange={(e) => update({ project_id: e.target.value || null })}
                  >
                    <option value="">No project</option>
                    {options(c.projects)}
                  </select>
                </label>
                <label>
                  Due date
                  <input
                    type="date"
                    value={data.due_date || ''}
                    onChange={(e) => update({ due_date: e.target.value || null })}
                  />
                </label>
                <label>
                  Parent
                  <select
                    value={data.parent_id || ''}
                    onChange={(e) => update({ parent_id: e.target.value || null })}
                  >
                    <option value="">No parent</option>
                    {issues
                      .filter((i) => i.id !== item?.id)
                      .map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.key} · {i.title}
                        </option>
                      ))}
                  </select>
                </label>
              </div>
              <label>
                <span>
                  <GitBranch size={13} /> Git branch
                </span>
              </label>
              <div className="branch">
                <input
                  aria-label="Git branch"
                  value={data.gitBranchName || ''}
                  required={!!item}
                  placeholder="Generate from key and title"
                  onChange={(e) => update({ gitBranchName: e.target.value || undefined })}
                />
                {data.gitBranchName && <CopyButton text={data.gitBranchName} />}
              </div>
              {!!labels.length && (
                <div className="labels">
                  {labels.map((l) => {
                    const selected = ids.includes(l.id),
                      group = c.label_groups.find((g) => g.id === l.group_id)
                    return (
                      <button
                        key={l.id}
                        aria-pressed={selected}
                        className={'tag ' + (selected ? 'active' : '')}
                        type="button"
                        onClick={() => {
                          const others = ids.filter(
                            (id) =>
                              !group ||
                              group.selection === 'multiple' ||
                              !labels.some((x) => x.id === id && x.group_id === group.id),
                          )
                          update({
                            label_ids: selected ? ids.filter((id) => id !== l.id) : [...others, l.id],
                          })
                        }}
                      >
                        <i style={{ background: l.color }} />
                        {group && group.name + ' / '}
                        {l.name}
                      </button>
                    )
                  })}
                </div>
              )}
              <footer>
                {issueKey && (
                  <button
                    type="button"
                    onClick={() => {
                      setDraft({})
                      setEditing(false)
                    }}
                  >
                    Reset
                  </button>
                )}
                <button disabled={busy || (!!item && !Object.keys(draft).length)} className="primary">
                  {issueKey ? 'Save changes' : 'Create issue'}
                </button>
              </footer>
            </form>
            {item && <Related item={item} refresh={load} />}
          </>
        )}
      </div>
    </Modal>
  )
}
