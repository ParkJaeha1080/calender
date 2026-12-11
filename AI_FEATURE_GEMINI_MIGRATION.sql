-- Gemini-powered UI proposal implementation tracking
-- Run once in Supabase SQL Editor.
alter table public.ai_feature_proposals
  add column if not exists github_pr_url text,
  add column if not exists implementation_error text;

create index if not exists ai_feature_proposals_gemini_queue_idx
  on public.ai_feature_proposals(status, implementation_status, created_at)
  where status = 'approved';
