CREATE TABLE teams (
 id TEXT PRIMARY KEY NOT NULL CHECK(id GLOB '[A-Z][A-Z][A-Z]'),
 name TEXT NOT NULL
);
CREATE TABLE members (
 id TEXT PRIMARY KEY NOT NULL,
 name TEXT NOT NULL,
 email TEXT UNIQUE COLLATE NOCASE
);
CREATE TABLE projects (
 id TEXT PRIMARY KEY NOT NULL,
 name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
 status TEXT NOT NULL DEFAULT 'Planned',
 lead_id TEXT REFERENCES members ON DELETE SET NULL
);
CREATE TABLE label_groups (
 selection TEXT NOT NULL DEFAULT 'single' CHECK(selection IN ('single','multiple')),
 id TEXT PRIMARY KEY NOT NULL,
 name TEXT NOT NULL,
 team_id TEXT REFERENCES teams ON DELETE CASCADE
);
CREATE TABLE labels (
 id TEXT PRIMARY KEY NOT NULL,
 name TEXT NOT NULL,
 color TEXT NOT NULL,
 group_id TEXT REFERENCES label_groups ON DELETE CASCADE,
 team_id TEXT REFERENCES teams ON DELETE CASCADE
);
CREATE TABLE issues (
 id TEXT PRIMARY KEY NOT NULL,
 team_id TEXT NOT NULL REFERENCES teams,
 number INTEGER NOT NULL CHECK(number > 0),
 key TEXT GENERATED ALWAYS AS (team_id || '-' || number) STORED UNIQUE,
 title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
 status TEXT NOT NULL CHECK(status IN ('Backlog','Todo','In Progress','In Review','Done','Canceled','Duplicate')),
 priority TEXT NOT NULL CHECK(priority IN ('Urgent','High','Medium','Low','None')),
 gitBranchName TEXT NOT NULL,
 due_date TEXT,
 parent_id TEXT REFERENCES issues ON DELETE SET NULL,
 assignee_id TEXT REFERENCES members ON DELETE SET NULL,
 project_id TEXT REFERENCES projects ON DELETE SET NULL,
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
 UNIQUE(team_id, number)
);
CREATE INDEX issues_parent ON issues(parent_id);
CREATE INDEX issues_recent ON issues(updated_at DESC, id);
CREATE TABLE issue_labels (
 issue_id TEXT NOT NULL REFERENCES issues ON DELETE CASCADE,
 label_id TEXT NOT NULL REFERENCES labels ON DELETE CASCADE,
 PRIMARY KEY(issue_id,label_id)
);
CREATE TRIGGER valid_label BEFORE INSERT ON issue_labels BEGIN
 SELECT RAISE(ABORT,'invalid label selection') WHERE EXISTS (
  SELECT 1 FROM labels l JOIN issues i ON i.id=NEW.issue_id
  WHERE l.id=NEW.label_id AND (l.team_id <> i.team_id OR EXISTS (
   SELECT 1 FROM issue_labels il JOIN labels other ON other.id=il.label_id
   WHERE il.issue_id=i.id AND other.group_id=l.group_id
   AND (SELECT selection FROM label_groups WHERE id=l.group_id)='single'
  ))
 );
END;
CREATE TRIGGER valid_parent BEFORE UPDATE OF parent_id ON issues BEGIN
 SELECT RAISE(ABORT,'cyclic parent') WHERE NEW.id IN (
  WITH RECURSIVE ancestors(id) AS (
   SELECT NEW.parent_id UNION SELECT i.parent_id FROM issues i JOIN ancestors a ON i.id=a.id
  ) SELECT id FROM ancestors
 );
END;
CREATE TABLE comments (
 id TEXT PRIMARY KEY NOT NULL,
 issue_id TEXT NOT NULL REFERENCES issues ON DELETE CASCADE,
 author TEXT NOT NULL, body TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE INDEX comments_issue ON comments(issue_id,created_at);
CREATE TABLE links (
 id TEXT PRIMARY KEY NOT NULL,
 issue_id TEXT NOT NULL REFERENCES issues ON DELETE CASCADE,
 title TEXT NOT NULL, url TEXT NOT NULL
);
CREATE INDEX links_issue ON links(issue_id);
CREATE TABLE attachments (
 id TEXT PRIMARY KEY NOT NULL,
 name TEXT NOT NULL, type TEXT NOT NULL, size INTEGER NOT NULL
);
CREATE TABLE tokens (
 id TEXT PRIMARY KEY NOT NULL,
 name TEXT NOT NULL, hash TEXT NOT NULL UNIQUE,
 scope TEXT NOT NULL CHECK(scope IN ('read','write','admin')),
 created_at TEXT NOT NULL
);
CREATE TABLE webhooks (
 id TEXT PRIMARY KEY NOT NULL,
 url TEXT NOT NULL, secret TEXT, events TEXT NOT NULL
);
