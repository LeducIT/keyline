(() => {
  "use strict";

  const ISSUES = [
    {
      key: "ENG-142",
      team: "ENG",
      title: "Add streamable HTTP transport for /mcp endpoint",
      status: "in-progress",
      statusLabel: "In Progress",
      priority: "urgent",
      priorityLabel: "Urgent",
      actor: "agent",
      actorName: "coding-agent",
      labels: ["mcp", "worker"],
      description: "Expose all 13 MCP tools over /mcp with stateless Streamable HTTP and scoped Bearer token auth.",
      comments: [
        { actor: "agent", author: "coding-agent", time: "4m ago", text: "Implemented JSON-RPC tool handlers in src/worker/mcp.ts and verified schema validation against D1." },
        { actor: "human", author: "Alex", time: "2m ago", text: "Looks super clean — let us add rate-limit headers before merging to dev." }
      ]
    },
    {
      key: "ENG-143",
      team: "ENG",
      title: "Drag-and-drop image upload to R2 in Markdown comments",
      status: "in-review",
      statusLabel: "In Review",
      priority: "high",
      priorityLabel: "High",
      actor: "human",
      actorName: "Maya",
      labels: ["r2", "ui"],
      description: "Allow pasting or dropping screenshots directly into the comment editor, uploading to Cloudflare R2 and inserting clean Markdown image links.",
      comments: [
        { actor: "human", author: "Maya", time: "18m ago", text: "Tested drag-and-drop and clipboard paste on Safari and Chrome. Ready for review." }
      ]
    },
    {
      key: "ENG-144",
      team: "ENG",
      title: "Preserve sequential team counters during Linear GraphQL import",
      status: "todo",
      statusLabel: "Todo",
      priority: "high",
      priorityLabel: "High",
      actor: "agent",
      actorName: "triage-agent",
      labels: ["migration", "d1"],
      description: "Import teams, projects, labels, issues, and comments from Linear while keeping exact ENG-* / OPS-* issue numbers and advancing the D1 sequence.",
      comments: [
        { actor: "agent", author: "triage-agent", time: "32m ago", text: "Created via /mcp create_issue after scanning Linear export requirements." }
      ]
    },
    {
      key: "ENG-139",
      team: "ENG",
      title: "HMAC-SHA256 signature verification for outbound webhooks",
      status: "done",
      statusLabel: "Done",
      priority: "medium",
      priorityLabel: "Medium",
      actor: "agent",
      actorName: "coding-agent",
      labels: ["webhooks", "security"],
      description: "Sign issue.created, issue.updated, comment.created, and comment.updated webhook deliveries with X-Keyline-Signature using Web Crypto.",
      comments: [
        { actor: "agent", author: "coding-agent", time: "2h ago", text: "Shipped with unit tests covering HMAC-SHA256 verification. Moved to Done." }
      ]
    },
    {
      key: "ENG-138",
      team: "ENG",
      title: "Cmd+K command palette with instant key and title filtering",
      status: "done",
      statusLabel: "Done",
      priority: "medium",
      priorityLabel: "Medium",
      actor: "human",
      actorName: "Alex",
      labels: ["ui", "ux"],
      description: "Keyboard-first navigation across issues, teams, and view switches using shared design/tokens.css.",
      comments: [
        { actor: "human", author: "Alex", time: "3h ago", text: "Sub-10ms filtering verified on 1,000+ issues." }
      ]
    },
    {
      key: "OPS-41",
      team: "OPS",
      title: "Configure Cloudflare Access email One-Time PIN policy",
      status: "in-progress",
      statusLabel: "In Progress",
      priority: "high",
      priorityLabel: "High",
      actor: "human",
      actorName: "Maya",
      labels: ["auth", "cloudflare"],
      description: "Protect human dashboard routes with Cloudflare Access email OTP while serving /mcp and /api/v1/* on a Bearer-token hostname.",
      comments: [
        { actor: "human", author: "Maya", time: "25m ago", text: "Verified /api/v1/me and /mcp return 401 without a Bearer token on the agent hostname." }
      ]
    },
    {
      key: "OPS-42",
      team: "OPS",
      title: "Add scoped read-only Bearer token preset for CI bots",
      status: "todo",
      statusLabel: "Todo",
      priority: "low",
      priorityLabel: "Low",
      actor: "agent",
      actorName: "ops-agent",
      labels: ["auth", "mcp"],
      description: "Support read-only API tokens for status dashboards and release-note generators.",
      comments: [
        { actor: "agent", author: "ops-agent", time: "1h ago", text: "Using workspace scopes: read, write, and admin." }
      ]
    }
  ];

  const AGENT_FEED = [
    {
      tool: "mcp.update_issue",
      actor: "coding-agent",
      key: "ENG-142",
      time: "2m ago",
      payload: '{ "issue": "ENG-142", "status": "In Progress", "priority": "Urgent" }'
    },
    {
      tool: "mcp.create_issue",
      actor: "triage-agent",
      key: "ENG-144",
      time: "32m ago",
      payload: '{ "team_id": "ENG", "title": "Preserve sequential team counters during Linear GraphQL import", "priority": "High" }'
    },
    {
      tool: "mcp.add_comment",
      actor: "coding-agent",
      key: "ENG-139",
      time: "2h ago",
      payload: '{ "issue": "ENG-139", "body": "All webhook signature tests passing. Moving ticket to Done." }'
    },
    {
      tool: "mcp.search_issues",
      actor: "ops-agent",
      key: "OPS-41",
      time: "2h ago",
      payload: '{ "q": "Cloudflare Access", "team_id": "OPS" }'
    }
  ];

  const SNIPPETS = {
    mcp: [
      "{",
      '  "mcpServers": {',
      '    "keyline": {',
      '      "url": "https://your-keyline.example.com/mcp",',
      '      "headers": {',
      '        "Authorization": "Bearer kl_your_scoped_token"',
      "      }",
      "    }",
      "  }",
      "}"
    ].join("\n"),
    rest: [
      "curl -X POST https://your-keyline.example.com/api/v1/issues \\",
      '  -H "Authorization: Bearer kl_your_scoped_token" \\',
      '  -H "Content-Type: application/json" \\',
      "  -d '{",
      '    "team_id": "ENG",',
      '    "title": "Ship dark-mode tokens to web app",',
      '    "status": "Todo",',
      '    "priority": "High"',
      "  }'"
    ].join("\n"),
    webhook: [
      "{",
      '  "id": "d290f1ee-6c54-4b01-90e6-d701748f0851",',
      '  "event": "issue.updated",',
      '  "data": {',
      '    "id": "8f3c2a1b-4d5e-6f70-8a9b-0c1d2e3f4a5b",',
      '    "team_id": "ENG",',
      '    "number": 142,',
      '    "key": "ENG-142",',
      '    "title": "Add streamable HTTP transport for /mcp endpoint",',
      '    "status": "In Review",',
      '    "priority": "Urgent",',
      '    "gitBranchName": "eng-142-add-streamable-http-transport",',
      '    "label_ids": ["5c8e3f21-9b14-4d7c-8e2a-1f6b9a0d4e32"],',
      '    "updated_at": "2026-12-19T09:30:00.000Z"',
      "  }",
      "}"
    ].join("\n")
  };

  const DEPLOY_ALL_SCRIPT = [
    "# 1. Clone, install dependencies, and copy example config",
    "# 2. Provision D1 database and R2 bucket",
    "# 3-4. Guarded until wrangler.toml has database_id, CF_ACCESS_TEAM_DOMAIN, and CF_ACCESS_AUD",
    "git clone https://github.com/LeducIT/keyline.git && cd keyline && npm ci && cp wrangler.toml.example wrangler.toml &&",
    "npx wrangler d1 create keyline && npx wrangler r2 bucket create keyline-files &&",
    'if grep -qE \'replace-with-d1-database-id|CF_ACCESS_TEAM_DOMAIN[[:space:]]*=[[:space:]]*""|CF_ACCESS_AUD[[:space:]]*=[[:space:]]*""\' wrangler.toml; then',
    '  printf \'\\nPaused before migrations and deploy.\\n\'',
    '  printf \'Edit wrangler.toml with your D1 database_id and Cloudflare Access values (CF_ACCESS_TEAM_DOMAIN, CF_ACCESS_AUD).\\n\'',
    '  printf \'See https://github.com/LeducIT/keyline#deploy-to-cloudflare, then run:\\n\'',
    '  printf \'  npx wrangler d1 migrations apply DB --remote && npm run build && npx wrangler deploy\\n\'',
    "else",
    "  npx wrangler d1 migrations apply DB --remote && npm run build && npx wrangler deploy",
    "fi"
  ].join("\n");

  const COLUMNS = [
    { id: "todo", label: "Todo" },
    { id: "in-progress", label: "In Progress" },
    { id: "in-review", label: "In Review" },
    { id: "done", label: "Done" }
  ];

  const FOCUSABLE_SELECTOR = [
    "a[href]",
    "button:not([disabled])",
    "input:not([disabled])",
    "textarea:not([disabled])",
    "select:not([disabled])",
    '[tabindex]:not([tabindex="-1"])'
  ].join(", ");

  const state = {
    view: "board",
    team: "ALL",
    snippet: "mcp",
    cmdkIndex: 0
  };

  const copyTimers = new WeakMap();
  let issueReturnFocus = null;
  let cmdkReturnFocus = null;
  let scrollLocked = false;

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  function filteredIssues() {
    return state.team === "ALL" ? ISSUES : ISSUES.filter((i) => i.team === state.team);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function getActiveModal() {
    const cmdkModal = $("#cmdkModal");
    if (cmdkModal && !cmdkModal.hidden) return cmdkModal;
    const issueModal = $("#issueModal");
    if (issueModal && !issueModal.hidden) return issueModal;
    return null;
  }

  function syncScrollLock() {
    const shouldLock = Boolean(getActiveModal());
    if (shouldLock && !scrollLocked) {
      const scrollbarWidth = Math.max(0, window.innerWidth - document.documentElement.clientWidth);
      document.documentElement.classList.add("is-modal-open");
      if (scrollbarWidth > 0) {
        document.body.style.paddingRight = scrollbarWidth + "px";
      }
      scrollLocked = true;
    } else if (!shouldLock && scrollLocked) {
      document.documentElement.classList.remove("is-modal-open");
      document.body.style.paddingRight = "";
      scrollLocked = false;
    }
  }

  function getFocusableElements(container) {
    return Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR)).filter((el) => {
      if (el.hasAttribute("hidden")) return false;
      if (el.getAttribute("aria-hidden") === "true") return false;
      return true;
    });
  }

  function renderMockup() {
    const canvas = $("#appCanvas");
    const items = filteredIssues();

    const teamTitle = state.team === "ALL" ? "All Teams" : state.team === "ENG" ? "ENG · Engineering" : "OPS · Operations";
    $("#mockupTitle").textContent = state.view === "agent" ? teamTitle + " · Agent Feed" : teamTitle;
    $("#mockupMeta").textContent =
      state.view === "agent"
        ? "Live /mcp tool invocations"
        : items.length + " issue" + (items.length === 1 ? "" : "s") + " · Click any ticket to inspect";

    canvas.setAttribute("aria-labelledby", "view-tab-" + state.view);

    if (state.view === "board") {
      const colsHtml = COLUMNS.map((col) => {
        const colIssues = items.filter((i) => i.status === col.id);
        const cardsHtml = colIssues.map((issue) => {
          const labelsHtml = issue.labels.map((l) => '<span class="label-pill">' + escapeHtml(l) + "</span>").join("");
          return (
            '<button type="button" class="issue-card" data-issue="' + issue.key + '">' +
            '<div class="issue-card-top">' +
            '<span class="issue-key">' + issue.key + "</span>" +
            '<span class="actor-chip actor-' + issue.actor + '">' + (issue.actor === "agent" ? "Agent" : "Human") + "</span>" +
            "</div>" +
            '<div class="issue-title">' + escapeHtml(issue.title) + "</div>" +
            '<div class="issue-card-foot">' +
            '<span class="priority-pill prio-' + issue.priority + '">' + issue.priorityLabel + "</span>" +
            labelsHtml +
            "</div></button>"
          );
        }).join("");
        return (
          '<div class="board-col">' +
          '<div class="board-col-head">' +
          '<span class="status-dot status-' + col.id + '"></span>' +
          "<span>" + col.label + "</span>" +
          '<span class="board-col-count">' + colIssues.length + "</span>" +
          "</div>" + cardsHtml + "</div>"
        );
      }).join("");
      canvas.innerHTML = '<div class="board-grid">' + colsHtml + "</div>";
    } else if (state.view === "list") {
      const order = ["in-progress", "in-review", "todo", "done"];
      canvas.innerHTML = order.map((statusId) => {
        const col = COLUMNS.find((c) => c.id === statusId);
        const group = items.filter((i) => i.status === statusId);
        if (!group.length) return "";
        const rowsHtml = group.map((issue) => (
          '<button type="button" class="list-row" data-issue="' + issue.key + '">' +
          '<span class="issue-key">' + issue.key + "</span>" +
          '<span class="list-row-title">' + escapeHtml(issue.title) + "</span>" +
          '<span class="list-row-badges">' +
          '<span class="priority-pill prio-' + issue.priority + '">' + issue.priorityLabel + "</span>" +
          '<span class="actor-chip actor-' + issue.actor + '">' + (issue.actor === "agent" ? "Agent" : "Human") + "</span>" +
          "</span>" +
          "</button>"
        )).join("");
        return (
          '<div class="list-group">' +
          '<div class="list-group-head">' +
          '<span class="status-dot status-' + statusId + '"></span>' +
          "<span>" + col.label + "</span>" +
          '<span class="board-col-count">' + group.length + "</span>" +
          "</div>" + rowsHtml + "</div>"
        );
      }).join("");
    } else {
      const feed = state.team === "ALL" ? AGENT_FEED : AGENT_FEED.filter((f) => f.key.startsWith(state.team + "-"));
      canvas.innerHTML = '<div class="agent-feed">' + feed.map((entry) => (
        '<div class="feed-item">' +
        '<div class="feed-top">' +
        '<span class="actor-chip actor-agent">' + escapeHtml(entry.actor) + "</span>" +
        '<span class="feed-tool">' + escapeHtml(entry.tool) + "</span>" +
        '<span class="issue-key">' + entry.key + "</span>" +
        '<span class="feed-time">' + entry.time + "</span>" +
        "</div>" +
        '<pre class="feed-payload"><code>' + escapeHtml(entry.payload) + "</code></pre>" +
        "</div>"
      )).join("") + "</div>";
    }

    $$("[data-issue]").forEach((el) => {
      el.addEventListener("click", () => openIssueModal(el.getAttribute("data-issue"), { returnFocus: el }));
    });
  }

  function setView(view) {
    state.view = view;
    $$("[data-view]").forEach((btn) => {
      const active = btn.getAttribute("data-view") === view;
      btn.classList.toggle("is-active", active);
      if (btn.getAttribute("role") === "tab") {
        btn.setAttribute("aria-selected", active ? "true" : "false");
        btn.setAttribute("tabindex", active ? "0" : "-1");
      } else {
        btn.setAttribute("aria-pressed", active ? "true" : "false");
      }
    });
    renderMockup();
  }

  function setTeam(team) {
    state.team = team;
    $$("[data-team]").forEach((btn) => {
      const active = btn.getAttribute("data-team") === team;
      btn.classList.toggle("is-team-active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    });
    renderMockup();
  }

  function openIssueModal(key, options = {}) {
    const issue = ISSUES.find((i) => i.key === key);
    if (!issue) return;

    const modal = $("#issueModal");
    if (modal.hidden) {
      const preferred = options.returnFocus;
      const activeEl = document.activeElement;
      const cmdkModal = $("#cmdkModal");
      const isUsable = (el) =>
        Boolean(el && el !== document.body && el !== document.documentElement && (!cmdkModal || !cmdkModal.contains(el)));
      if (isUsable(preferred)) {
        issueReturnFocus = preferred;
      } else if (isUsable(activeEl)) {
        issueReturnFocus = activeEl;
      } else if (isUsable(cmdkReturnFocus)) {
        issueReturnFocus = cmdkReturnFocus;
      }
    }

    $("#issueModalKey").textContent = issue.key + " · " + issue.team;
    $("#issueModalTitle").textContent = issue.title;
    $("#issueModalMeta").innerHTML =
      '<span class="label-pill"><span class="status-dot status-' + issue.status + '" style="display:inline-block;margin-right:6px;vertical-align:middle;"></span>' + issue.statusLabel + "</span>" +
      '<span class="priority-pill prio-' + issue.priority + '">' + issue.priorityLabel + "</span>" +
      '<span class="actor-chip actor-' + issue.actor + '">' + (issue.actor === "agent" ? "Agent" : "Human") + " · " + escapeHtml(issue.actorName) + "</span>" +
      issue.labels.map((l) => '<span class="label-pill">' + escapeHtml(l) + "</span>").join("");
    $("#issueModalDesc").textContent = issue.description;
    $("#issueModalComments").innerHTML = issue.comments.map((c) => (
      '<div class="comment-card">' +
      '<div class="comment-head">' +
      '<span class="actor-chip actor-' + c.actor + '">' + (c.actor === "agent" ? "Agent" : "Human") + "</span>" +
      "<strong>" + escapeHtml(c.author) + "</strong>" +
      '<span class="comment-time">' + c.time + "</span>" +
      "</div>" +
      '<p class="comment-body">' + escapeHtml(c.text) + "</p>" +
      "</div>"
    )).join("");

    modal.hidden = false;
    modal.setAttribute("aria-hidden", "false");
    const scrollEl = $("#issueModalScroll");
    if (scrollEl) scrollEl.scrollTop = 0;
    syncScrollLock();

    const closeBtn = $("#closeIssueModal");
    if (closeBtn) closeBtn.focus({ preventScroll: true });
  }

  function closeIssueModal(options = {}) {
    const { restoreFocus = true } = options;
    const modal = $("#issueModal");
    if (modal.hidden) return;
    modal.hidden = true;
    modal.setAttribute("aria-hidden", "true");
    syncScrollLock();
    if (restoreFocus && $("#cmdkModal").hidden) {
      const target =
        issueReturnFocus && issueReturnFocus.isConnected && typeof issueReturnFocus.focus === "function"
          ? issueReturnFocus
          : $("#openCmdK");
      if (target && typeof target.focus === "function") {
        target.focus({ preventScroll: true });
      }
    }
    issueReturnFocus = null;
  }

  function focusViewTab(view) {
    const tab = $("#view-tab-" + view);
    if (tab && typeof tab.focus === "function") {
      tab.focus();
    }
  }

  function getCmdkItems(query) {
    const q = query.trim().toLowerCase();
    const issueItems = ISSUES.map((i) => ({
      type: "issue",
      key: i.key,
      label: i.title,
      badge: i.actor === "agent" ? "Agent" : "Human",
      search: (i.key + " " + i.title + " " + i.labels.join(" ") + " " + i.statusLabel).toLowerCase(),
      run: (prevFocus) => openIssueModal(i.key, { returnFocus: prevFocus })
    }));

    const actions = [
      {
        type: "action",
        key: "VIEW",
        label: "Switch preview to Kanban Board",
        badge: "View",
        search: "board kanban view",
        run: () => {
          closeIssueModal({ restoreFocus: false });
          setView("board");
          focusViewTab("board");
        }
      },
      {
        type: "action",
        key: "VIEW",
        label: "Switch preview to List View",
        badge: "View",
        search: "list view",
        run: () => {
          closeIssueModal({ restoreFocus: false });
          setView("list");
          focusViewTab("list");
        }
      },
      {
        type: "action",
        key: "MCP",
        label: "Switch preview to Agent Feed (/mcp)",
        badge: "MCP",
        search: "agent feed mcp activity",
        run: () => {
          closeIssueModal({ restoreFocus: false });
          setView("agent");
          focusViewTab("agent");
        }
      },
      {
        type: "action",
        key: "DEPLOY",
        label: "Jump to Deploy on Cloudflare",
        badge: "Jump",
        search: "deploy cloudflare wrangler d1 r2",
        run: () => {
          closeIssueModal({ restoreFocus: false });
          const deploySection = $("#deploy");
          if (deploySection) {
            if (location.hash !== "#deploy" && window.history && typeof window.history.replaceState === "function") {
              window.history.replaceState(null, "", "#deploy");
            }
            if (typeof deploySection.scrollIntoView === "function") {
              deploySection.scrollIntoView({ behavior: "instant", block: "start" });
            }
            if (!deploySection.hasAttribute("tabindex")) {
              deploySection.setAttribute("tabindex", "-1");
            }
            deploySection.focus({ preventScroll: true });
          }
        }
      }
    ];

    const all = issueItems.concat(actions);
    return q ? all.filter((item) => item.search.includes(q)) : all;
  }

  function updateCmdkSelection(newIndex, options = {}) {
    const { scroll = true } = options;
    const buttons = $$("#cmdkResults [data-cmdk-idx]");
    if (!buttons.length) return;
    state.cmdkIndex = ((newIndex % buttons.length) + buttons.length) % buttons.length;
    buttons.forEach((btn, idx) => {
      const selected = idx === state.cmdkIndex;
      btn.classList.toggle("is-selected", selected);
      btn.setAttribute("aria-selected", selected ? "true" : "false");
      if (selected && scroll && typeof btn.scrollIntoView === "function") {
        btn.scrollIntoView({ block: "nearest" });
      }
    });
  }

  function executeCmdkItem(idx) {
    const items = getCmdkItems($("#cmdkInput").value);
    const chosen = items[idx];
    if (!chosen) return;
    const prevFocus = cmdkReturnFocus;
    closeCmdk({ restoreFocus: false });
    chosen.run(prevFocus);
  }

  function renderCmdkResults() {
    const input = $("#cmdkInput");
    const resultsEl = $("#cmdkResults");
    const items = getCmdkItems(input.value);
    if (state.cmdkIndex >= items.length) state.cmdkIndex = 0;

    if (!items.length) {
      resultsEl.innerHTML = '<div class="cmdk-empty">No matching issues or commands.</div>';
      return;
    }

    resultsEl.innerHTML = items.map((item, idx) => (
      '<button type="button" class="cmdk-item ' + (idx === state.cmdkIndex ? "is-selected" : "") + '" role="option" aria-selected="' + (idx === state.cmdkIndex ? "true" : "false") + '" data-cmdk-idx="' + idx + '">' +
      '<span class="issue-key">' + escapeHtml(item.key) + "</span>" +
      '<span class="list-row-title">' + escapeHtml(item.label) + "</span>" +
      '<span class="label-pill">' + escapeHtml(item.badge) + "</span>" +
      "</button>"
    )).join("");

    $$("#cmdkResults [data-cmdk-idx]").forEach((btn) => {
      const idx = Number(btn.getAttribute("data-cmdk-idx"));
      btn.addEventListener("click", () => executeCmdkItem(idx));
      btn.addEventListener("focus", () => updateCmdkSelection(idx, { scroll: true }));
    });
  }

  function openCmdk() {
    const modal = $("#cmdkModal");
    if (modal.hidden) {
      cmdkReturnFocus = document.activeElement;
    }
    modal.hidden = false;
    modal.setAttribute("aria-hidden", "false");
    state.cmdkIndex = 0;
    const input = $("#cmdkInput");
    input.value = "";
    renderCmdkResults();
    const resultsEl = $("#cmdkResults");
    if (resultsEl) resultsEl.scrollTop = 0;
    syncScrollLock();
    input.focus({ preventScroll: true });
  }

  function closeCmdk(options = {}) {
    const { restoreFocus = true } = options;
    const modal = $("#cmdkModal");
    if (modal.hidden) return;
    modal.hidden = true;
    modal.setAttribute("aria-hidden", "true");
    syncScrollLock();

    if (restoreFocus) {
      if (!$("#issueModal").hidden) {
        const closeBtn = $("#closeIssueModal");
        if (closeBtn) closeBtn.focus({ preventScroll: true });
      } else if (cmdkReturnFocus && cmdkReturnFocus.isConnected && typeof cmdkReturnFocus.focus === "function") {
        cmdkReturnFocus.focus({ preventScroll: true });
      }
    }
    cmdkReturnFocus = null;
  }

  function setSnippet(name) {
    state.snippet = name;
    $$("[data-snippet]").forEach((btn) => {
      const active = btn.getAttribute("data-snippet") === name;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
      btn.setAttribute("tabindex", active ? "0" : "-1");
    });
    const body = $("#codePanelBody");
    if (body) body.setAttribute("aria-labelledby", "snippet-tab-" + name);
    $("#codePanelContent").textContent = SNIPPETS[name] || "";
  }

  function bindTablist(tablistEl, onActivate) {
    if (!tablistEl) return;
    tablistEl.addEventListener("keydown", (e) => {
      const tabs = Array.from(tablistEl.querySelectorAll('[role="tab"]'));
      if (!tabs.length) return;
      const current = tabs.indexOf(document.activeElement);
      if (current === -1) return;

      let next = null;
      if (e.key === "ArrowRight") next = (current + 1) % tabs.length;
      else if (e.key === "ArrowLeft") next = (current - 1 + tabs.length) % tabs.length;
      else if (e.key === "Home") next = 0;
      else if (e.key === "End") next = tabs.length - 1;

      if (next !== null) {
        e.preventDefault();
        onActivate(tabs[next]);
        tabs[next].focus();
      }
    });
  }

  async function copyText(text, btn) {
    let copied = false;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      try {
        await navigator.clipboard.writeText(text);
        copied = true;
      } catch {
        copied = false;
      }
    }

    if (!copied && typeof document.execCommand === "function") {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      ta.style.pointerEvents = "none";
      document.body.appendChild(ta);
      ta.select();
      try {
        copied = Boolean(document.execCommand("copy"));
      } catch {
        copied = false;
      }
      ta.remove();
    }

    const label = btn.querySelector(".copy-label") || btn;
    if (!btn.dataset.originalLabel) {
      btn.dataset.originalLabel = label.textContent;
    }

    const prevTimer = copyTimers.get(btn);
    if (prevTimer) clearTimeout(prevTimer);

    const live = $("#copyLiveRegion");
    if (copied) {
      btn.classList.remove("is-copy-failed");
      btn.classList.add("is-copied");
      label.textContent = "Copied";
      if (live) live.textContent = "Copied to clipboard";
    } else {
      btn.classList.remove("is-copied");
      btn.classList.add("is-copy-failed");
      label.textContent = "Copy failed";
      if (live) live.textContent = "Copy failed";
    }

    const timer = setTimeout(() => {
      btn.classList.remove("is-copied", "is-copy-failed");
      label.textContent = btn.dataset.originalLabel;
      copyTimers.delete(btn);
    }, 1600);
    copyTimers.set(btn, timer);
  }

  function preventBackdropScrollLeak(backdropEl) {
    if (!backdropEl) return;
    backdropEl.addEventListener("wheel", (e) => {
      if (e.ctrlKey) return;
      const scrollHost = e.target.closest(".cmdk-results, .issue-dialog-scroll");
      if (!scrollHost || scrollHost.scrollHeight <= scrollHost.clientHeight) {
        e.preventDefault();
        return;
      }
      const atTop = scrollHost.scrollTop <= 0 && e.deltaY < 0;
      const atBottom =
        scrollHost.scrollTop + scrollHost.clientHeight >= scrollHost.scrollHeight - 1 &&
        e.deltaY > 0;
      if (atTop || atBottom) {
        e.preventDefault();
      }
    }, { passive: false });
  }

  $$("[data-view]").forEach((btn) => {
    btn.addEventListener("click", () => setView(btn.getAttribute("data-view")));
  });

  $$("[data-team]").forEach((btn) => {
    btn.addEventListener("click", () => setTeam(btn.getAttribute("data-team")));
  });

  $$("[data-snippet]").forEach((btn) => {
    btn.addEventListener("click", () => setSnippet(btn.getAttribute("data-snippet")));
  });

  bindTablist($("#viewTablist"), (tab) => setView(tab.getAttribute("data-view")));
  bindTablist($("#snippetTablist"), (tab) => setSnippet(tab.getAttribute("data-snippet")));

  $$("[data-copy]").forEach((btn) => {
    btn.addEventListener("click", () => copyText(btn.getAttribute("data-copy"), btn));
  });

  const copyAllDeployBtn = $("#copyAllDeploy");
  if (copyAllDeployBtn) {
    copyAllDeployBtn.addEventListener("click", (e) => {
      copyText(DEPLOY_ALL_SCRIPT, e.currentTarget);
    });
  }

  $("#copyCodePanel").addEventListener("click", (e) => {
    copyText(SNIPPETS[state.snippet] || "", e.currentTarget);
  });

  $("#openCmdK").addEventListener("click", openCmdk);
  $("#closeIssueModal").addEventListener("click", () => closeIssueModal());

  $("#cmdkModal").addEventListener("click", (e) => {
    if (e.target === e.currentTarget) closeCmdk();
  });

  $("#issueModal").addEventListener("click", (e) => {
    if (e.target === e.currentTarget) closeIssueModal();
  });

  preventBackdropScrollLeak($("#cmdkModal"));
  preventBackdropScrollLeak($("#issueModal"));

  $("#cmdkInput").addEventListener("input", () => {
    state.cmdkIndex = 0;
    renderCmdkResults();
  });

  document.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      if ($("#cmdkModal").hidden) openCmdk();
      else closeCmdk();
      return;
    }

    if (e.key === "Escape") {
      if (!$("#cmdkModal").hidden) {
        e.preventDefault();
        closeCmdk();
        return;
      }
      if (!$("#issueModal").hidden) {
        e.preventDefault();
        closeIssueModal();
        return;
      }
      return;
    }

    const activeModal = getActiveModal();
    if (activeModal && e.key === "Tab") {
      const dialog = activeModal.querySelector('[role="dialog"]');
      const focusables = dialog ? getFocusableElements(dialog) : [];
      if (!focusables.length) {
        e.preventDefault();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const activeEl = document.activeElement;

      if (!dialog.contains(activeEl)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
        return;
      }
      if (e.shiftKey && activeEl === first) {
        e.preventDefault();
        last.focus();
        return;
      }
      if (!e.shiftKey && activeEl === last) {
        e.preventDefault();
        first.focus();
        return;
      }
      return;
    }

    if (!$("#cmdkModal").hidden) {
      const items = getCmdkItems($("#cmdkInput").value);
      if (!items.length) return;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        updateCmdkSelection(state.cmdkIndex + 1, { scroll: true });
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        updateCmdkSelection(state.cmdkIndex - 1, { scroll: true });
      } else if (e.key === "Enter") {
        e.preventDefault();
        const focusedItem = document.activeElement && document.activeElement.closest
          ? document.activeElement.closest("#cmdkResults [data-cmdk-idx]")
          : null;
        const idx = focusedItem ? Number(focusedItem.getAttribute("data-cmdk-idx")) : state.cmdkIndex;
        executeCmdkItem(idx);
      }
    }
  });

  const navToggle = $("#navToggle");
  const navLinks = $("#navLinks");
  navToggle.addEventListener("click", () => {
    const open = navLinks.classList.toggle("is-open");
    navToggle.setAttribute("aria-expanded", open ? "true" : "false");
  });
  navLinks.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      navLinks.classList.remove("is-open");
      navToggle.setAttribute("aria-expanded", "false");
    });
  });

  setSnippet("mcp");
  renderMockup();
})();
