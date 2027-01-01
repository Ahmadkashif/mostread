-- The check results and written reasons of an earlier approved file. Empty when they were not kept.
alter table version add column checks text;
alter table version add column reasons text;
-- Only a new approval overwrites the results in the document's row. So they belong to an earlier file for certain when the row still names the same approval.
update version set (checks, reasons) = (select p.approved_checks, p.reasons from paper p where p.id = version.paper_id)
  where exists (select 1 from paper p where p.id = version.paper_id and p.status <> 'approved' and p.approved_at = version.approved_at and p.approved_by = version.approved_by and p.approved_checks <> '[]');
