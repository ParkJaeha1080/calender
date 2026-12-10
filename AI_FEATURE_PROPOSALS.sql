-- Family Calendar: Gemini AI feature proposal review
-- Supabase SQL Editor에서 한 번 실행하세요.

create table if not exists public.ai_feature_proposals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text not null,
  implementation_plan text not null,
  affected_areas text not null default '',
  acceptance_criteria text not null default '',
  status text not null default 'pending'
    check (status in ('pending','approved','rejected')),
  reviewer_note text,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id)
);

alter table public.ai_feature_proposals enable row level security;

drop policy if exists "Users submit own AI feature proposals" on public.ai_feature_proposals;
create policy "Users submit own AI feature proposals"
on public.ai_feature_proposals for insert to authenticated
with check (auth.uid() = user_id);

drop policy if exists "Users read own AI feature proposals" on public.ai_feature_proposals;
create policy "Users read own AI feature proposals"
on public.ai_feature_proposals for select to authenticated
using (auth.uid() = user_id);

drop policy if exists "Admins read all AI feature proposals" on public.ai_feature_proposals;
create policy "Admins read all AI feature proposals"
on public.ai_feature_proposals for select to authenticated
using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "Admins review AI feature proposals" on public.ai_feature_proposals;
create policy "Admins review AI feature proposals"
on public.ai_feature_proposals for update to authenticated
using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

create index if not exists ai_feature_proposals_status_created_idx
on public.ai_feature_proposals(status, created_at desc);
