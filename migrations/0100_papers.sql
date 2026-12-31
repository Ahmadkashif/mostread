-- One PDF and what we know about it.
create table paper (
  id text primary key,
  workspace_id text not null references organization(id) on delete cascade,
  name text not null,
  status text not null default 'reading' check (status in ('reading', 'ready', 'approved', 'failed')),
  error text,
  original_id text not null,
  -- The file we work from. It differs from the original only when a scan was given words.
  work_id text not null,
  title text not null default '',
  lang text not null default 'en-US',
  pages integer not null default 0,
  source text not null default 'read' check (source in ('read', 'tags')),
  source_why text not null default '',
  has_tags integer not null default 0,
  facts text not null default '{}',
  before text not null default '[]',
  made text,
  pile text check (pile in ('fix', 'exception', 'down')),
  pile_by text,
  pile_at text,
  exception text,
  exception_note text not null default '',
  -- The draft made from the current tags. Empty when something changed since.
  draft_id text,
  draft_checks text not null default '[]',
  draft_said text not null default '[]',
  approved_id text,
  approved_by text,
  approved_at text,
  approved_checks text not null default '[]',
  reasons text not null default '{}',
  remark text not null default '',
  remark_by text not null default '',
  remark_at text,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index paper_workspace on paper (workspace_id, status);

-- One page: its blocks in reading order, and what is drawn on it, packed.
create table sheet (
  id text primary key,
  workspace_id text not null references organization(id) on delete cascade,
  paper_id text not null references paper(id) on delete cascade,
  page integer not null,
  width real not null,
  height real not null,
  scan integer not null default 0,
  blocks text not null,
  drawn text not null,
  seen_by text,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  unique (paper_id, page)
);

-- Each change a person made to a page, with the page as it was, so it can be undone.
create table change (
  id text primary key,
  workspace_id text not null references organization(id) on delete cascade,
  paper_id text not null references paper(id) on delete cascade,
  page integer not null,
  what text not null,
  by_name text not null,
  before text not null,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index change_paper on change (paper_id, created_at);

-- A download report. The newest one is used.
create table report (
  id text primary key,
  workspace_id text not null references organization(id) on delete cascade,
  name text not null,
  kind text not null,
  counted text not null,
  rows text not null,
  total integer not null,
  note text not null default '',
  by_name text not null,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

create table place (
  id text primary key,
  workspace_id text not null references organization(id) on delete cascade,
  body text not null default 'small' check (body in ('large', 'small', 'special')),
  contact text not null default '',
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  unique (workspace_id)
);
