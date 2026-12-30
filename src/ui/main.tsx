import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  ArrowDownLeft,
  Box,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Columns3,
  CornerDownRight,
  Layers3,
  List,
  ListFilter,
  Menu,
  Network,
  Plus,
  Search,
  Settings2,
  SquarePen,
  Users,
  X,
} from 'lucide-react'
import '@fontsource-variable/inter/index.css'
import '@fontsource-variable/jetbrains-mono/index.css'
import './styles.css'
import { statuses, priorities, resources, type Issue, type Resource } from '../shared'
import {
  api,
  Avatar,
  choices,
  options,
  message,
  Modal,
  Priority,
  Status,
  Workspace,
  useWorkspace,
  type Draft,
  type Catalog,
} from './common'
import { IssueDrawer } from './issue'
import { Settings } from './settings'

type Filters = Partial<
  Record<'team_id' | 'status' | 'priority' | 'assignee_id' | 'project_id' | 'label_id', string>
>
function matches(row: Issue, filters: Filters) {
  return Object.entries(filters).every(
    ([key, v]) =>
      !v ||
      (key === 'label_id'
        ? row.label_ids.includes(v)
        : key === 'assignee_id' && v === 'unassigned'
          ? !row.assignee_id
          : row[key as keyof Issue] === v),
  )
}
function FilterBar({ filters, set }: { filters: Filters; set: (v: Filters) => void }) {
  const { catalog: c } = useWorkspace()
  return (
    <div className="filters">
      {Object.entries({
        team_id: 'Team',
        status: 'Status',
        priority: 'Priority',
        label_id: 'Label',
        assignee_id: 'Assignee',
        project_id: 'Project',
      }).map(([field, label]) => (
        <select
          aria-label={label}
          key={field}
          value={filters[field as keyof Filters] || ''}
          onChange={(e) => set({ ...filters, [field]: e.target.value })}
        >
          <option value="">All · {label}</option>
          {field === 'status' ? (
            choices(statuses)
          ) : field === 'priority' ? (
            choices(priorities)
          ) : field === 'label_id' ? (
            options(c.labels)
          ) : field === 'team_id' ? (
            options(c.teams)
          ) : field === 'project_id' ? (
            options(c.projects)
          ) : (
            <>
              <option value="unassigned">Unassigned</option>
              {options(c.members)}
            </>
          )}
        </select>
      ))}
      <button onClick={() => set({})}>Reset</button>
    </div>
  )
}
function Row({ row, board }: { row: Issue; board: boolean }) {
  const { open, catalog } = useWorkspace()
  const member = catalog.members.find((m) => m.id === row.assignee_id)
  return (
    <button
      className={board ? 'card' : 'row'}
      draggable={board}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = 'move'
        e.dataTransfer.setData('text/plain', row.id)
      }}
      onClick={() => open(row.key)}
      onKeyDown={(e) => {
        if (!['ArrowDown', 'ArrowUp', 'j', 'k'].includes(e.key)) return
        e.preventDefault()
        const rows = Array.from(document.querySelectorAll<HTMLButtonElement>('.row,.card'))
        rows[rows.indexOf(e.currentTarget) + (['ArrowDown', 'j'].includes(e.key) ? 1 : -1)]?.focus()
      }}
    >
      <Priority value={row.priority} />
      <code>{row.key}</code>
      {!board && <Status value={row.status} />}
      {row.parent_key && (
        <span className="parent">
          <CornerDownRight size={13} />
          {row.parent_key}
        </span>
      )}
      <strong>{row.title}</strong>
      {!!row.child_count && (
        <span className="subCount">
          <Network size={13} />
          {row.child_count}
        </span>
      )}
      <span className="tags">
        {catalog.labels
          .filter((l) => row.label_ids.includes(l.id))
          .map((l) => (
            <span className="tag" key={l.id}>
              <i style={{ background: l.color }} />
              {l.name}
            </span>
          ))}
      </span>
      {row.due_date && (
        <span
          className={
            'date ' +
            (row.due_date < new Date().toISOString().slice(0, 10) &&
            !['Done', 'Duplicate', 'Canceled'].includes(row.status)
              ? 'late'
              : '')
          }
          title={row.due_date}
        >
          <CalendarDays size={13} />
          {new Date(row.due_date + 'T12:00:00').toLocaleDateString(undefined, {
            month: 'short',
            day: 'numeric',
          })}
        </span>
      )}
      <Avatar name={member?.name} />
    </button>
  )
}
function Group({
  status,
  rows,
  board,
  move,
}: {
  status: Issue['status']
  rows: Issue[]
  board: boolean
  move: (id: string, status: Issue['status']) => void
}) {
  const { create } = useWorkspace()
  const [fold, setFold] = useState(false),
    [over, setOver] = useState(false)
  return (
    <section
      className={'group ' + (over ? 'over' : '')}
      onDragOver={(e) => {
        if (board) {
          e.preventDefault()
          setOver(true)
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        if (board) move(e.dataTransfer.getData('text/plain'), status)
      }}
    >
      <div className="groupHead">
        <button onClick={() => setFold(!fold)} aria-expanded={!fold}>
          {!board && (fold ? <ChevronRight size={14} /> : <ChevronDown size={14} />)}
          <Status value={status} />
          {status}
          <small>{rows.length}</small>
        </button>
        <button className="icon" title={'Add to ' + status} onClick={() => create({ status })}>
          <Plus size={16} />
        </button>
      </div>
      {!fold && rows.map((row) => <Row key={row.id} row={row} board={board} />)}
      {board && !fold && (
        <button className="addCard" onClick={() => create({ status })}>
          <Plus size={15} />
          Add issue
        </button>
      )}
    </section>
  )
}
function Palette({
  close,
  filter,
  view,
}: {
  close: () => void
  filter: (f: Filters) => void
  view: (b: boolean) => void
}) {
  const { issues, catalog, open, create } = useWorkspace()
  const [q, setQ] = useState(''),
    [cursor, setCursor] = useState(0)
  const has = (s: string) => s.toLowerCase().includes(q.trim().toLowerCase())
  const actions = [
    ...issues
      .filter((i) => has(i.key + ' ' + i.title))
      .slice(0, 8)
      .map((i) => ({ title: i.key + '  ' + i.title, run: () => open(i.key) })),
    { title: q ? 'Create issue “' + q + '”' : 'Create issue', run: () => create({ title: q }) },
    ...[
      { title: 'Show all issues', run: () => filter({}) },
      { title: 'Switch to board', run: () => view(true) },
      { title: 'Switch to list', run: () => view(false) },
      ...statuses.map((status) => ({ title: 'Filter by ' + status, run: () => filter({ status }) })),
      ...catalog.teams.map((t) => ({
        title: 'Filter by ' + t.name,
        run: () => filter({ team_id: t.id }),
      })),
    ].filter((a) => has(a.title)),
  ]
  function choose(i: number) {
    close()
    actions[i]?.run()
  }
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    list.current?.children[cursor]?.scrollIntoView?.({ block: 'nearest' })
  }, [cursor])
  return (
    <Modal kind="palette" close={close} label="Quick search">
      <div className="lookup">
        <Search />
        <input
          autoFocus
          placeholder="Search issues or run a command…"
          value={q}
          onChange={(e) => {
            setQ(e.target.value)
            setCursor(0)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') choose(cursor)
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              setCursor((cursor + (e.key === 'ArrowUp' ? -1 : 1) + actions.length) % actions.length)
            }
          }}
        />
        <kbd>Esc</kbd>
      </div>
      <div ref={list} className="commands">
        {actions.map((a, i) => (
          <button className={cursor === i ? 'active' : ''} key={i} onClick={() => choose(i)}>
            {a.title}
            {cursor === i && <ArrowDownLeft size={14} />}
          </button>
        ))}
      </div>
    </Modal>
  )
}
function issueKeyFromUrl() {
  const key = location.pathname.match(/^\/issues?\/([^/]+)\/?$/i)?.[1] ?? location.hash.slice(1)
  return /^[a-z]{3}-\d+$/i.test(key) ? key.toUpperCase() : ''
}
export function App() {
  const [loadError, setLoadError] = useState('')
  const [catalog, setCatalog] = useState<Catalog>(),
    [issues, setIssues] = useState<Issue[]>([]),
    [me, setMe] = useState('')
  const [filters, setFilters] = useState<Filters>({}),
    [filtering, setFiltering] = useState(false),
    [board, setBoard] = useState(false)
  const [palette, setPalette] = useState(false),
    [settings, setSettings] = useState<Resource>(),
    [menu, setMenu] = useState(false)
  const [key, setKey] = useState(issueKeyFromUrl),
    [draft, setDraft] = useState<Draft>(),
    [toast, setToast] = useState('')
  const timer = useRef<number>(0),
    request = useRef(0)
  function notify(text: string) {
    window.clearTimeout(timer.current)
    setToast(text)
    timer.current = window.setTimeout(() => setToast(''), 4200)
  }
  async function reload() {
    const epoch = ++request.current
    try {
      const [user, entries] = await Promise.all([
        api<{ name: string }>('me'),
        Promise.all(resources.map(async (kind) => [kind, await api(kind)])),
      ])
      let page: Issue[],
        all: Issue[] = []
      do {
        page = await api<Issue[]>('issues?limit=200&offset=' + all.length)
        all.push(...page)
      } while (page.length === 200)
      if (request.current !== epoch) return
      setMe(user.name)
      setCatalog(Object.fromEntries(entries))
      setIssues(all)
    } catch (e) {
      if (request.current === epoch) {
        setLoadError(message(e))
        notify(message(e))
      }
    }
  }
  function open(issueKey = '') {
    const path = issueKey ? '/issue/' + issueKey : '/'
    if (location.pathname !== path || location.hash) history.pushState(null, '', path + location.search)
    setDraft(undefined)
    setKey(issueKey)
  }
  function create(initial: Draft = {}) {
    if (!catalog?.teams.length) {
      setSettings('teams')
      return
    }
    setDraft({
      team_id: filters.team_id || catalog.teams[0].id,
      project_id: filters.project_id || null,
      status: (filters.status || 'Todo') as Issue['status'],
      priority: (filters.priority || 'None') as Issue['priority'],
      assignee_id: filters.assignee_id === 'unassigned' ? null : filters.assignee_id || null,
      label_ids: filters.label_id ? [filters.label_id] : [],
      ...initial,
    })
  }
  useEffect(() => {
    void reload()
    function syncLocation() {
      setKey(issueKeyFromUrl())
      setDraft(undefined)
    }
    window.addEventListener('popstate', syncLocation)
    window.addEventListener('hashchange', syncLocation)
    const interval = setInterval(() => {
      if (!document.hidden) void reload()
    }, 60000)
    return () => {
      window.removeEventListener('popstate', syncLocation)
      window.removeEventListener('hashchange', syncLocation)
      clearInterval(interval)
    }
  }, [])
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (!settings && !draft) setPalette(!palette)
        return
      }
      if (
        !document.querySelector('dialog[open]') &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !/INPUT|SELECT|TEXTAREA/.test((e.target as HTMLElement).tagName)
      ) {
        if (e.key === 'c') create()
        if (e.key === '/') {
          e.preventDefault()
          setPalette(true)
        }
        if (e.key === 'Escape') setMenu(false)
      }
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  })
  if (!catalog)
    return (
      <div className="empty">
        <Layers3 />
        <h2>{loadError || 'Opening Keyline…'}</h2>
        <button onClick={reload}>Retry</button>
      </div>
    )
  const rows = issues.filter((i) => matches(i, filters))
  const count = Object.values(filters).filter(Boolean).length
  const section =
    catalog.teams.find((t) => t.id === filters.team_id)?.name ||
    catalog.projects.find((t) => t.id === filters.project_id)?.name ||
    'All issues'
  function navigate(f: Filters) {
    setFilters(f)
    setFiltering(false)
    setMenu(false)
    open()
  }
  async function move(id: string, status: Issue['status']) {
    const source = issues.find((i) => i.id === id)
    if (!source || source.status === status) return
    setIssues((prev) => prev.map((i) => (i.id === id ? { ...i, status } : i)))
    try {
      await api('issues/' + id, 'PATCH', { status })
    } catch (e) {
      notify(message(e))
      await reload()
    }
  }
  return (
    <Workspace.Provider value={{ catalog, issues, open, create, reload, notify }}>
      <div className={'shell ' + (menu ? 'showNav' : '')}>
        {menu && (
          <button className="scrim" onClick={() => setMenu(false)} aria-label="Close navigation" />
        )}
        <aside>
          <div className="brand">
            <svg width="25" height="25" viewBox="0 0 24 24" fill="currentColor">
              <path d="M2 4a2 2 0 0 1 2-2h4v20H4a2 2 0 0 1-2-2zM10 10l6-8h7l-8 10 8 10h-7l-6-8z" />
            </svg>
            Keyline
          </div>
          <button className="search" onClick={() => setPalette(true)}>
            <Search />
            Search<kbd>⌘ K</kbd>
          </button>
          <nav>
            <button
              className={!filters.team_id && !filters.project_id ? 'active' : ''}
              onClick={() => navigate({})}
            >
              <Layers3 />
              All issues<small>{issues.length}</small>
            </button>
            <h4>
              Teams
              <button title="Manage teams" onClick={() => setSettings('teams')}>
                <Plus />
              </button>
            </h4>
            {catalog.teams.map((t) => (
              <button
                key={t.id}
                className={filters.team_id === t.id ? 'active' : ''}
                onClick={() => navigate({ team_id: t.id })}
              >
                <Users />
                {t.name}
                <code>{t.id}</code>
              </button>
            ))}
            <h4>
              Projects
              <button title="Manage projects" onClick={() => setSettings('projects')}>
                <Plus />
              </button>
            </h4>
            {catalog.projects.map((p) => (
              <button
                key={p.id}
                className={filters.project_id === p.id ? 'active' : ''}
                onClick={() => navigate({ project_id: p.id })}
              >
                <Box />
                {p.name}
              </button>
            ))}
          </nav>
          <button onClick={() => setSettings('teams')}>
            <Settings2 />
            Settings
          </button>
          <div className="profile">
            <Avatar name={me} />
            <span>{me}</span>
          </div>
        </aside>
        <main>
          <header>
            <button className="icon mobile" title="Menu" onClick={() => setMenu(true)}>
              <Menu />
            </button>
            <Layers3 size={17} />
            <h1>{section}</h1>
            <span className="count">{rows.length}</span>
            <button className="primary" onClick={() => create()}>
              <SquarePen size={15} />
              New issue<kbd>C</kbd>
            </button>
          </header>
          <div className="toolbar">
            <div className="switch">
              <button className={!board ? 'active' : ''} onClick={() => setBoard(false)}>
                <List />
                List
              </button>
              <button className={board ? 'active' : ''} onClick={() => setBoard(true)}>
                <Columns3 />
                Board
              </button>
            </div>
            <button
              className={filtering || count ? 'active' : ''}
              onClick={() => setFiltering(!filtering)}
            >
              <ListFilter />
              Filter {count || ''}
            </button>
            {!!count && (
              <button className="icon" title="Clear filters" onClick={() => setFilters({})}>
                <X />
              </button>
            )}
          </div>
          {filtering && <FilterBar filters={filters} set={setFilters} />}
          {!catalog.teams.length || (!board && !rows.length) ? (
            <div className="empty">
              <div className="emptyIcon">
                <Layers3 size={32} />
              </div>
              <h2>
                {!catalog.teams.length
                  ? 'Create your first team'
                  : count
                    ? 'No matching issues'
                    : 'Your issue list is empty'}
              </h2>
              <p>
                {!catalog.teams.length
                  ? 'Choose a three-letter prefix for your issue keys, like ENG-1.'
                  : count
                    ? 'Try a different filter or clear your selection.'
                    : 'Create an issue to start tracking work with your team.'}
              </p>
              <button className="primary" onClick={() => (count ? navigate({}) : create())}>
                <Plus size={16} />
                {!catalog.teams.length ? 'Create team' : count ? 'Clear filters' : 'New issue'}
              </button>
            </div>
          ) : (
            <div className={board ? 'board' : 'list'}>
              {statuses
                .map((s) => ({ s, items: rows.filter((r) => r.status === s) }))
                .filter((g) => board || g.items.length)
                .map(({ s, items }) => (
                  <Group key={s} status={s} rows={items} board={board} move={move} />
                ))}
            </div>
          )}
        </main>
      </div>
      {(draft || key) && (
        <IssueDrawer
          key={draft ? 'new' : key}
          issueKey={draft ? '' : key}
          initial={draft}
          close={() => (draft ? setDraft(undefined) : open())}
        />
      )}
      {settings && (
        <Settings
          initial={settings}
          close={() => {
            setSettings(undefined)
            setMenu(false)
          }}
        />
      )}
      {palette && (
        <Palette
          close={() => setPalette(false)}
          filter={navigate}
          view={(b) => {
            open()
            setBoard(b)
          }}
        />
      )}
      {toast &&
        createPortal(
          <div role="status" className="toast">
            {toast}
          </div>,
          document.querySelector('dialog[open] .dialogBody') || document.body,
        )}
    </Workspace.Provider>
  )
}
