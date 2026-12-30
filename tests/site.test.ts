// @vitest-environment jsdom
import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import * as schema from '../src/worker/schemas'
import { events, statuses } from '../src/shared'

const root = resolve(__dirname, '..')
const read = (rel: string) => readFileSync(resolve(root, rel), 'utf8')

function mountSite() {
  const html = read('site/index.html')
  const bodyMatch = html.match(/<body>([\s\S]*?)<script\s+src="\.\/app\.js"/i)
  if (!bodyMatch) throw new Error('Could not parse site/index.html body')
  document.documentElement.className = ''
  document.body.className = ''
  document.body.style.paddingRight = ''
  document.body.innerHTML = bodyMatch[1]
  const script = read('site/app.js')
  new Function(script)()
}

describe('design tokens and static site invariants', () => {
  it('keeps design/tokens.css and site/tokens.css byte-for-byte identical', () => {
    expect(read('site/tokens.css')).toBe(read('design/tokens.css'))
  })

  it('aliases --kl-status-* tokens to the canonical SPA status tokens', () => {
    const tokens = read('design/tokens.css')
    for (const name of ['backlog', 'todo', 'in-progress', 'in-review', 'done', 'canceled', 'duplicate']) {
      expect(tokens).toContain(`--kl-status-${name}: var(--${name});`)
    }
  })

  it('excludes .wrangler and wrangler configs in site/.assetsignore', () => {
    const ignore = read('site/.assetsignore')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
    expect(ignore).toContain('wrangler.toml')
    expect(ignore).toContain('wrangler.toml.example')
    expect(ignore.some((l) => l === '.wrangler' || l === '.wrangler/')).toBe(true)
  })

  it('self-hosts Inter and JetBrains Mono variable fonts without Google Fonts', () => {
    const html = read('site/index.html')
    const css = read('site/styles.css')
    expect(html).not.toContain('fonts.googleapis.com')
    expect(html).not.toContain('fonts.gstatic.com')
    expect(existsSync(resolve(root, 'site/fonts/inter-latin-wght-normal.woff2'))).toBe(true)
    expect(existsSync(resolve(root, 'site/fonts/jetbrains-mono-latin-wght-normal.woff2'))).toBe(true)
    expect(css).toContain('font-display: optional;')
    expect(css).not.toContain('font-display: swap;')
  })

  it('publishes accurate metadata, ARIA landmarks, webhook events, and deploy steps', () => {
    const html = read('site/index.html')
    expect(html).not.toContain('summary_large_image')
    expect(html).not.toMatch(/role="img"[^>]*arch-diagram|arch-diagram[^>]*role="img"/)
    expect(html).not.toContain('kl_live_')
    expect(html).not.toContain('keyline-attachments')
    expect(html).not.toContain('6-line')
    expect(html).not.toContain('6 tools')
    expect(html).toContain('13 tools')
    for (const ev of events) {
      expect(html).toContain(`<code>${ev}</code>`)
    }
    expect(html).toContain('npx wrangler d1 create keyline')
    expect(html).toContain('npx wrangler r2 bucket create keyline-files')
    expect(html).toContain('npx wrangler d1 migrations apply DB --remote')
    expect(html).toContain('npm run build &amp;&amp; npx wrangler deploy')
    expect(html).toContain('CF_ACCESS_TEAM_DOMAIN')
    expect(html).toContain('CF_ACCESS_AUD')
  })

  it('scopes all :hover rules inside (hover: hover) and (pointer: fine)', () => {
    const css = read('site/styles.css')
    const stripped = css.replace(/@media\s*\(hover:\s*hover\)\s*and\s*\(pointer:\s*fine\)\s*\{[\s\S]*?\n\}/g, '')
    expect(stripped).not.toMatch(/:hover\b/)
  })
})

describe('site/app.js snippets and interactive behavior', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    mountSite()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    document.body.innerHTML = ''
    document.documentElement.className = ''
    document.body.className = ''
  })

  it('validates published mcp.json, REST API, and Webhook snippets against real Worker schemas', () => {
    const codeEl = document.querySelector('#codePanelContent')!

    // mcp.json
    const mcpSnippet = JSON.parse(codeEl.textContent || '')
    expect(mcpSnippet.mcpServers.keyline.url).toMatch(/\/mcp$/)
    expect(mcpSnippet.mcpServers.keyline.headers.Authorization).toMatch(/^Bearer kl_[a-z_]+$/)
    expect(codeEl.textContent).not.toContain('kl_live_')

    // REST API
    document.querySelector<HTMLButtonElement>('[data-snippet="rest"]')!.click()
    const restText = codeEl.textContent || ''
    expect(restText).toContain('/api/v1/issues')
    expect(restText).toContain('Bearer kl_')
    expect(restText).not.toContain('kl_live_')
    const bodyMatch = restText.match(/-d '([\s\S]*)'/)
    expect(bodyMatch).toBeTruthy()
    const parsedRestBody = schema.create.parse(JSON.parse(bodyMatch![1]))
    expect(parsedRestBody.team_id).toBe('ENG')
    expect(parsedRestBody.priority).toBe('High')

    // Webhook
    document.querySelector<HTMLButtonElement>('[data-snippet="webhook"]')!.click()
    const hookPayload = JSON.parse(codeEl.textContent || '')
    expect(Object.keys(hookPayload).sort()).toEqual(['data', 'event', 'id'])
    expect(events).toContain(hookPayload.event)
    expect(statuses).toContain(hookPayload.data.status)
    expect(hookPayload).not.toHaveProperty('timestamp')
    expect(hookPayload).not.toHaveProperty('actor')
    expect(hookPayload).not.toHaveProperty('issue')
  })

  it('validates every Agent Feed payload against the real MCP tool Zod schemas', () => {
    document.querySelector<HTMLButtonElement>('[data-view="agent"]')!.click()
    const feedItems = Array.from(document.querySelectorAll('.feed-item'))
    expect(feedItems.length).toBeGreaterThanOrEqual(4)

    const toolSchemas: Record<string, { parse: (v: unknown) => unknown }> = {
      'mcp.update_issue': schema.patch.extend(schema.byIssue.shape),
      'mcp.create_issue': schema.create,
      'mcp.add_comment': schema.byIssue.extend({ body: schema.comment.shape.body }),
      'mcp.search_issues': schema.filters.extend({ q: schema.filters.shape.q.unwrap() }),
    }

    for (const item of feedItems) {
      const tool = item.querySelector('.feed-tool')!.textContent!.trim()
      const payload = JSON.parse(item.querySelector('.feed-payload code')!.textContent!)
      expect(toolSchemas[tool]).toBeDefined()
      expect(() => toolSchemas[tool].parse(payload)).not.toThrow()
    }
  })

  it('supports ARIA tab roles and arrow-key navigation on both view and snippet tablists', () => {
    const viewTabs = Array.from(document.querySelectorAll<HTMLButtonElement>('#viewTablist [role="tab"]'))
    expect(viewTabs).toHaveLength(3)
    viewTabs[0].focus()
    viewTabs[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    expect(viewTabs[1].getAttribute('aria-selected')).toBe('true')
    expect(viewTabs[0].getAttribute('aria-selected')).toBe('false')
    expect(document.activeElement).toBe(viewTabs[1])

    const snippetTabs = Array.from(document.querySelectorAll<HTMLButtonElement>('#snippetTablist [role="tab"]'))
    expect(snippetTabs).toHaveLength(3)
    snippetTabs[0].focus()
    snippetTabs[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    expect(snippetTabs[1].getAttribute('aria-selected')).toBe('true')
    expect(snippetTabs[0].getAttribute('aria-selected')).toBe('false')
    expect(document.activeElement).toBe(snippetTabs[1])
  })

  it('locks scroll, moves focus into the issue modal, traps Tab, and restores focus on close', () => {
    const card = document.querySelector<HTMLButtonElement>('[data-issue="ENG-142"]')!
    card.focus()
    card.click()

    const issueModal = document.querySelector<HTMLElement>('#issueModal')!
    const closeBtn = document.querySelector<HTMLButtonElement>('#closeIssueModal')!
    expect(issueModal.hidden).toBe(false)
    expect(document.documentElement.classList.contains('is-modal-open')).toBe(true)
    expect(document.activeElement).toBe(closeBtn)

    // Tab stays trapped inside the issue modal
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }))
    expect(issueModal.contains(document.activeElement)).toBe(true)

    closeBtn.click()
    expect(issueModal.hidden).toBe(true)
    expect(document.documentElement.classList.contains('is-modal-open')).toBe(false)
    expect(document.activeElement).toBe(card)
  })

  it('opens Cmd+K above issue modal, honors focused result on Tab+Enter, and closes issue modal on view switch', () => {
    document.querySelector<HTMLButtonElement>('[data-issue="ENG-142"]')!.click()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true, bubbles: true }))

    const cmdkModal = document.querySelector<HTMLElement>('#cmdkModal')!
    const issueModal = document.querySelector<HTMLElement>('#issueModal')!
    expect(cmdkModal.hidden).toBe(false)
    expect(issueModal.hidden).toBe(false)

    // Tab/focus to ENG-144 (index 2) and press Enter -> opens ENG-144, not ENG-142
    const targetItem = document.querySelector<HTMLButtonElement>('#cmdkResults [data-cmdk-idx="2"]')!
    targetItem.focus()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    expect(cmdkModal.hidden).toBe(true)
    expect(document.querySelector('#issueModalKey')!.textContent).toContain('ENG-144')

    // Re-open Cmd+K and run a view switch -> closes issue modal cleanly
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true, bubbles: true }))
    const listAction = Array.from(document.querySelectorAll<HTMLButtonElement>('#cmdkResults .cmdk-item')).find((b) =>
      b.textContent?.includes('List View'),
    )!
    listAction.click()
    expect(cmdkModal.hidden).toBe(true)
    expect(issueModal.hidden).toBe(true)
    expect(document.querySelector('#view-tab-list')!.getAttribute('aria-selected')).toBe('true')
  })

  it('reports Copy failures honestly and never gets stuck on Copied after rapid double-clicks', async () => {
    const copyBtn = document.querySelector<HTMLButtonElement>('#copyAllDeploy')!
    const label = copyBtn.querySelector('.copy-label')!
    expect(label.textContent).toBe('Copy all commands')

    // Both clipboard and execCommand fail -> must NOT report "Copied"
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
    })
    document.execCommand = vi.fn().mockReturnValue(false)

    copyBtn.click()
    await Promise.resolve()
    await Promise.resolve()
    expect(label.textContent).toBe('Copy failed')
    expect(copyBtn.classList.contains('is-copied')).toBe(false)

    vi.advanceTimersByTime(1700)
    expect(label.textContent).toBe('Copy all commands')

    // Succeeds and clicked twice within 1.6s -> must restore original label cleanly
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
    })
    copyBtn.click()
    await Promise.resolve()
    expect(label.textContent).toBe('Copied')

    vi.advanceTimersByTime(400)
    copyBtn.click()
    await Promise.resolve()
    expect(label.textContent).toBe('Copied')

    vi.advanceTimersByTime(1700)
    expect(label.textContent).toBe('Copy all commands')
    expect(copyBtn.classList.contains('is-copied')).toBe(false)
  })
})
