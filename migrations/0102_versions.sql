-- A file that was approved before the document was opened again. It never changes.
create table version (
  id text primary key,
  workspace_id text not null references organization(id) on delete cascade,
  paper_id text not null references paper(id) on delete cascade,
  file_id text not null,
  approved_by text not null,
  approved_at text not null,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index version_paper on version (paper_id, approved_at);
-- Documents that are open again now still have their last approved file.
insert into version (id, workspace_id, paper_id, file_id, approved_by, approved_at)
  select lower(hex(randomblob(16))), workspace_id, id, approved_id, coalesce(approved_by, ''), coalesce(approved_at, updated_at) from paper where status <> 'approved' and approved_id is not null;
update paper set approved_id = null where status <> 'approved';
