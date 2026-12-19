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
      description: "Expose list_issues, search_issues, get_issue, create_issue, update_issue, and add_comment over /mcp with scoped Bearer token auth.",
      comments: [
        { actor: "agent", author: "coding-agent", time: "4m ago", text: "Implemented JSON-RPC tool handlers in src/mcp/router.ts and verified schema validation against D1." },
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
      description: "Import teams, projects, labels, issues, and comments from Linear while keeping exact ENG-* / OPS-* issue numbers and advancing the D1 sequence table.",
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
      description: "Sign issue.created, issue.updated, and comment.created webhook deliveries with X-Keyline-Signature using Web Crypto.",
      comments: [
        { actor: "agent", author: "coding-agent", time: "2h ago", text: "Shipped with unit tests covering replay timestamp tolerance. Moved to Done." }
      ]
    },
    {
      key: "ENG-138",
      team: "ENG",
      title: "Cmd+K command palette with instant fuzzy filtering",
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
      description: "Protect human dashboard routes with Cloudflare Access email OTP while leaving /mcp and /api authenticated by Bearer tokens.",
      comments: [
        { actor: "human", author: "Maya", time: "25m ago", text: "Bypass rule configured for /mcp and /api/* so agents authenticate cleanly with Bearer tokens." }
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
        { actor: "agent", author: "ops-agent", time: "1h ago", text: "Proposed scope schema: issues:read, issues:write, comments:write." }
      ]
    }
  ];

  const AGENT_FEED = [
    {
      tool: "mcp.update_issue",
      actor: "coding-agent",
      key: "ENG-142",
      time: "2m ago",
      payload: '{ "key": "ENG-142", "status": "in_progress", "comment": "Implemented /mcp JSON-RPC router & D1 queries." }'
    },
    {
      tool: "mcp.create_issue",
      actor: "triage-agent",
      key: "ENG-144",
      time: "32m ago",
      payload: '{ "team": "ENG", "title": "Preserve sequential team counters during Linear GraphQL import", "priority": "high", "labels": ["migration", "d1"] }'
    },
    {
      tool: "mcp.add_comment",
      actor: "coding-agent",
      key: "ENG-139",
      time: "2h ago",
      payload: '{ "key": "ENG-139", "body": "All 14 webhook signature tests passing. Moving ticket to Done." }'
    },
    {
      tool: "mcp.search_issues",
      actor: "ops-agent",
      key: "OPS-41",
      time: "2h ago",
      payload: '{ "query": "Cloudflare Access OTP", "team": "OPS", "matches": 1 }'
    }
  ];

  const SNIPPETS = {
    mcp: [
      "{",
      '  "mcpServers": {',
      '    "keyline": {',
      '      "url": "https://your-keyline.example.com/mcp",',
      '      "headers": {',
      '        "Authorization": "Bearer kl_live_your_scoped_token"',
      "      }",
      "    }",
      "  }",
      "}"
    ].join("\n"),
    rest: [
      "curl -X POST https://your-keyline.example.com/api/issues \\",
      '  -H "Authorization: Bearer kl_live_your_scoped_token" \\',
      '  -H "Content-Type: application/json" \\',
      "  -d '{",
      '    "team": "ENG",',
      '    "title": "Ship dark-mode tokens to web app",',
      '    "priority": "high",',
      '    "labels": ["ui", "mcp"]',
      "  }'"
    ].join("\n"),
    webhook: [
      "{",
      '  "event": "issue.updated",',
      '  "timestamp": "2026-12-19T09:30:00Z",',
      '  "actor": { "type": "agent", "name": "coding-agent" },',
      '  "issue": {',
      '    "key": "ENG-142",',
      '    "title": "Add streamable HTTP transport for /mcp endpoint",',
      '    "status": "in_review",',
      '    "priority": "urgent"',
      "  }",
      "}"
    ].join("\n")
  };

  const COLUMNS = [
    { id: "todo", label: "Todo" },
    { id: "in-progress", label: "In Progress" },
    { id: "in-review", label: "In Review" },
    { id: "done", label: "Done" }
  ];

  const state = {
    view: "board",
    team: "ALL",
    snippet: "mcp",
    cmdkIndex: 0
  };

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

  function renderMockup() {
    const canvas = $("#appCanvas");
    const items = filteredIssues();

    const teamTitle = state.team === "ALL" ? "All Teams" : state.team === "ENG" ? "ENG · Engineering" : "OPS · Operations";
    $("#mockupTitle").textContent = state.view === "agent" ? teamTitle + " · Agent Feed" : teamTitle;
    $("#mockupMeta").textContent =
      state.view === "agent"
        ? "Live /mcp tool invocations"
        : items.length + " issue" + (items.length === 1 ? "" : "s") + " · Click any ticket to inspect";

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
          '<span class="priority-pill prio-' + issue.priority + '">' + issue.priorityLabel + "</span>" +
          '<span class="actor-chip actor-' + issue.actor + '">' + (issue.actor === "agent" ? "Agent" : "Human") + "</span>" +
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
      el.addEventListener("click", () => openIssueModal(el.getAttribute("data-issue")));
    });
  }

  function setView(view) {
    state.view = view;
    $$("[data-view]").forEach((btn) => {
      const active = btn.getAttribute("data-view") === view;
      btn.classList.toggle("is-active", active);
      if (btn.getAttribute("role") === "tab") {
        btn.setAttribute("aria-selected", active ? "true" : "false");
      }
    });
    renderMockup();
  }

  function setTeam(team) {
    state.team = team;
    $$("[data-team]").forEach((btn) => {
      btn.classList.toggle("is-team-active", btn.getAttribute("data-team") === team);
    });
    renderMockup();
  }

  function openIssueModal(key) {
    const issue = ISSUES.find((i) => i.key === key);
    if (!issue) return;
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
      '<span style="color:var(--kl-text-tertiary);margin-left:auto;">' + c.time + "</span>" +
      "</div>" +
      '<p class="comment-body">' + escapeHtml(c.text) + "</p>" +
      "</div>"
    )).join("");

    const modal = $("#issueModal");
    modal.hidden = false;
    modal.setAttribute("aria-hidden", "false");
  }

  function closeIssueModal() {
    const modal = $("#issueModal");
    modal.hidden = true;
    modal.setAttribute("aria-hidden", "true");
  }

  function getCmdkItems(query) {
    const q = query.trim().toLowerCase();
    const issueItems = ISSUES.map((i) => ({
      type: "issue",
      key: i.key,
      label: i.title,
      badge: i.actor === "agent" ? "Agent" : "Human",
      search: (i.key + " " + i.title + " " + i.labels.join(" ") + " " + i.statusLabel).toLowerCase(),
      run: () => openIssueModal(i.key)
    }));

    const actions = [
      { type: "action", key: "VIEW", label: "Switch preview to Kanban Board", badge: "View", search: "board kanban view", run: () => setView("board") },
      { type: "action", key: "VIEW", label: "Switch preview to List View", badge: "View", search: "list view", run: () => setView("list") },
      { type: "action", key: "MCP", label: "Switch preview to Agent Feed (/mcp)", badge: "MCP", search: "agent feed mcp activity", run: () => setView("agent") },
      { type: "action", key: "DEPLOY", label: "Jump to Deploy on Cloudflare", badge: "Jump", search: "deploy cloudflare wrangler d1 r2", run: () => { location.hash = "#deploy"; } }
    ];

    const all = issueItems.concat(actions);
    return q ? all.filter((item) => item.search.includes(q)) : all;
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
      '<button type="button" class="cmdk-item ' + (idx === state.cmdkIndex ? "is-selected" : "") + '" data-cmdk-idx="' + idx + '">' +
      '<span class="issue-key">' + escapeHtml(item.key) + "</span>" +
      '<span class="list-row-title">' + escapeHtml(item.label) + "</span>" +
      '<span class="label-pill">' + escapeHtml(item.badge) + "</span>" +
      "</button>"
    )).join("");

    $$("[data-cmdk-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.getAttribute("data-cmdk-idx"));
        closeCmdk();
        if (items[idx]) items[idx].run();
      });
    });
  }

  function openCmdk() {
    const modal = $("#cmdkModal");
    modal.hidden = false;
    modal.setAttribute("aria-hidden", "false");
    state.cmdkIndex = 0;
    const input = $("#cmdkInput");
    input.value = "";
    renderCmdkResults();
    setTimeout(() => input.focus(), 10);
  }

  function closeCmdk() {
    const modal = $("#cmdkModal");
    modal.hidden = true;
    modal.setAttribute("aria-hidden", "true");
  }

  function setSnippet(name) {
    state.snippet = name;
    $$("[data-snippet]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.getAttribute("data-snippet") === name);
    });
    $("#codePanelContent").textContent = SNIPPETS[name] || "";
  }

  async function copyText(text, btn) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    const label = btn.querySelector(".copy-label") || btn;
    const original = label.textContent;
    btn.classList.add("is-copied");
    label.textContent = "Copied";
    setTimeout(() => {
      btn.classList.remove("is-copied");
      label.textContent = original;
    }, 1600);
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

  $$("[data-copy]").forEach((btn) => {
    btn.addEventListener("click", () => copyText(btn.getAttribute("data-copy"), btn));
  });

  $("#copyCodePanel").addEventListener("click", (e) => {
    copyText(SNIPPETS[state.snippet] || "", e.currentTarget);
  });

  $("#openCmdK").addEventListener("click", openCmdk);
  $("#closeIssueModal").addEventListener("click", closeIssueModal);

  $("#cmdkModal").addEventListener("click", (e) => {
    if (e.target === e.currentTarget) closeCmdk();
  });

  $("#issueModal").addEventListener("click", (e) => {
    if (e.target === e.currentTarget) closeIssueModal();
  });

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
      if (!$("#cmdkModal").hidden) closeCmdk();
      if (!$("#issueModal").hidden) closeIssueModal();
      return;
    }

    if (!$("#cmdkModal").hidden) {
      const items = getCmdkItems($("#cmdkInput").value);
      if (!items.length) return;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        state.cmdkIndex = (state.cmdkIndex + 1) % items.length;
        renderCmdkResults();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        state.cmdkIndex = (state.cmdkIndex - 1 + items.length) % items.length;
        renderCmdkResults();
      } else if (e.key === "Enter") {
        e.preventDefault();
        const chosen = items[state.cmdkIndex];
        closeCmdk();
        if (chosen) chosen.run();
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
