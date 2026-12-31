-- When a document was first approved. It stays when someone opens the document again, so only an owner can delete it.
alter table paper add column finished_at text;
update paper set finished_at = coalesce(approved_at, updated_at) where status = 'approved' or approved_id is not null;
create trigger paper_finished after update of status on paper when new.status = 'approved' and new.finished_at is null
begin update paper set finished_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') where id = new.id; end;
create trigger paper_added_finished after insert on paper when new.status = 'approved' and new.finished_at is null
begin update paper set finished_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') where id = new.id; end;
