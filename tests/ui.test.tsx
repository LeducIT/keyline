// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, cleanup } from '@testing-library/react'
import { afterEach, beforeEach, it, expect, vi } from 'vitest'
import { App } from '../src/ui/main'

const issue = {
  id: 'issue',
  key: 'ENG-1',
  team_id: 'ENG',
  title: 'Add search',
  status: 'Todo',
  priority: 'High',
  label_ids: [],
  gitBranchName: 'eng-1-add-search',
  children: [],
  links: [],
  comments: [],
}
beforeEach(() => {
  window.location.hash = ''
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function () {
    this.open = false
  }
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      const route = url.split('?')[0].slice('/api/v1/'.length)
      const records: Record<string, unknown> = {
        me: { name: 'Developer' },
        teams: [{ id: 'ENG', name: 'Engineering' }],
        issues: [issue],
        'issues/ENG-1': issue,
      }
      if (init.method === 'PATCH') return Response.json({ ...issue, ...JSON.parse(String(init.body)) })
      return Response.json(records[route] || [])
    }),
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
it('opens a result with the command palette and edits a field', async () => {
  render(<App />)
  await screen.findByText('Add search')
  fireEvent.keyDown(window, { key: 'k', ctrlKey: true })
  const search = screen.getByPlaceholderText(/Search issues/)
  fireEvent.change(search, { target: { value: 'eng-1' } })
  fireEvent.keyDown(search, { key: 'Enter' })
  const title = await screen.findByLabelText('Issue title')
  fireEvent.change(title, { target: { value: 'Improve search' } })
  fireEvent.click(screen.getByText('Save changes'))
  await waitFor(() =>
    expect(fetch).toHaveBeenCalledWith(
      '/api/v1/issues/issue',
      expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ title: 'Improve search' }) }),
    ),
  )
})
it('moves a board card and filters by the new status', async () => {
  render(<App />)
  fireEvent.click(await screen.findByText('Board'))
  const card = screen.getByText('Add search').closest('button')!
  const destination = screen.getByTitle('Add to Done').closest('section')!
  fireEvent.drop(destination, { dataTransfer: { getData: () => issue.id } })
  expect(destination.contains(screen.getByText('Add search'))).toBe(true)
  expect(card.draggable).toBe(true)
  fireEvent.click(screen.getByText('Filter'))
  fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'Todo' } })
  expect(screen.queryByText('Add search')).toBeNull()
})
it('sends the selected token scope from settings', async () => {
  render(<App />)
  fireEvent.click(await screen.findByText('Settings'))
  fireEvent.click(screen.getByText('API tokens'))
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Bot' } })
  fireEvent.change(screen.getByLabelText('Scope'), { target: { value: 'write' } })
  fireEvent.click(screen.getByText('Create'))
  await waitFor(() =>
    expect(fetch).toHaveBeenCalledWith(
      '/api/v1/tokens',
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ name: 'Bot', scope: 'write' }) }),
    ),
  )
})
