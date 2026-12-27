-- Approved AI proposals -> implementation queue metadata
-- Run once in Supabase SQL Editor.
alter table public.ai_feature_proposals
  add column if not exists github_issue_url text,
  add column if not exists github_issue_number bigint,
  add column if not exists implementation_status text not null default 'awaiting_approval',
  add column if not exists implementation_pr_url text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'ai_feature_proposals_implementation_status_check'
      and conrelid = 'public.ai_feature_proposals'::regclass
  ) then
    alter table public.ai_feature_proposals
      add constraint ai_feature_proposals_implementation_status_check
      check (implementation_status in ('awaiting_approval','queued','in_progress','pr_ready','deployed','blocked'));
  end if;
end $$;

create index if not exists ai_feature_proposals_approved_queue_idx
  on public.ai_feature_proposals(status, implementation_status, created_at)
  where status = 'approved';
