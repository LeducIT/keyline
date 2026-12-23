import { createContext, useContext, useEffect, useRef, type ReactNode } from 'react'
import {
  Check,
  Circle,
  CircleDashed,
  CircleDot,
  Copy,
  CopyCheck,
  Disc3,
  Minus,
  SignalHigh,
  SignalLow,
  SignalMedium,
  TriangleAlert,
  UserRound,
  X,
  CircleX,
} from 'lucide-react'
import { priorities, statuses, type Issue, type Entry, type Resource } from '../shared'

export type Catalog = Record<Resource, Entry[]>
export type Draft = Partial<Issue>
export const Workspace = createContext<{
  catalog: Catalog
  issues: Issue[]
  reload: () => Promise<void>
  notify: (msg: string) => void
  open: (key?: string) => void
  create: (draft: Draft) => void
}>(null!)
export const useWorkspace = () => useContext(Workspace)
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
  }
}
export async function api<T = unknown>(path: string, method = 'GET', data?: unknown): Promise<T> {
  const upload = data instanceof FormData
  const res = await fetch('/api/v1/' + path, {
    method,
    headers: upload ? {} : { 'Content-Type': 'application/json' },
    body: upload ? data : JSON.stringify(data),
  })
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string }
    throw new ApiError(res.status, body.error || res.statusText)
  }
  return res.json()
}
export const message = (e: unknown) => (e instanceof Error ? e.message : 'Request failed')
export function Status({ value }: { value: Issue['status'] }) {
  const Icon = [CircleDashed, Circle, Disc3, CircleDot, Check, CircleX, CopyCheck][
    statuses.indexOf(value)
  ]
  return (
    <span className={'status s' + statuses.indexOf(value)} title={value}>
      <Icon size={15} />
    </span>
  )
}
export function Priority({ value }: { value: Issue['priority'] }) {
  const Icon = [TriangleAlert, SignalHigh, SignalMedium, SignalLow, Minus][priorities.indexOf(value)]
  return (
    <span className={'priority p' + priorities.indexOf(value)} title={value}>
      <Icon size={16} />
    </span>
  )
}
export function Avatar({ name }: { name?: string }) {
  return (
    <span
      className={'avatar ' + (name ? 'hue' + (name.charCodeAt(0) % 4) : 'unassigned')}
      title={name || 'Unassigned'}
    >
      {name ? (
        name
          .split('@')[0]
          .split(/[ ._-]/)
          .slice(0, 2)
          .map((s) => s[0])
          .join('')
          .toUpperCase()
      ) : (
        <UserRound size={12} />
      )}
    </span>
  )
}
export function CopyButton({ text }: { text: string }) {
  const { notify } = useWorkspace()
  return (
    <button
      type="button"
      className="icon"
      title="Copy"
      onClick={() =>
        navigator.clipboard.writeText(text).then(
          () => notify('Copied'),
          () => notify('Copy unavailable'),
        )
      }
    >
      <Copy size={14} />
    </button>
  )
}
export function Modal({
  children,
  close,
  kind = '',
  label,
}: {
  children: ReactNode
  close: () => void
  kind?: string
  label: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      aria-label={label}
      className={kind}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="dialogBody">{children}</div>
    </dialog>
  )
}
export const Close = ({ close }: { close: () => void }) => (
  <button type="button" title="Close" className="icon" onClick={close}>
    <X size={17} />
  </button>
)
export const options = (rows: Entry[]) =>
  rows.map((r) => (
    <option key={r.id} value={r.id}>
      {r.name}
    </option>
  ))
export const choices = (rows: readonly string[]) => rows.map((r) => <option key={r}>{r}</option>)
