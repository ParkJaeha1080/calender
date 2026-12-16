-- Google Calendar bridge for Family Calendar
-- Run this in the Supabase SQL Editor before using the sync feature.

create table if not exists public.google_calendar_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  local_event_id text not null,
  google_event_id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint google_calendar_links_user_local_unique unique (user_id, local_event_id),
  constraint google_calendar_links_user_google_unique unique (user_id, google_event_id)
);

alter table public.google_calendar_links enable row level security;

drop policy if exists "Users can read their own Google Calendar links" on public.google_calendar_links;
create policy "Users can read their own Google Calendar links"
  on public.google_calendar_links for select
  to authenticated using (auth.uid() = user_id);

drop policy if exists "Users can insert their own Google Calendar links" on public.google_calendar_links;
create policy "Users can insert their own Google Calendar links"
  on public.google_calendar_links for insert
  to authenticated with check (auth.uid() = user_id);

drop policy if exists "Users can update their own Google Calendar links" on public.google_calendar_links;
create policy "Users can update their own Google Calendar links"
  on public.google_calendar_links for update
  to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own Google Calendar links" on public.google_calendar_links;
create policy "Users can delete their own Google Calendar links"
  on public.google_calendar_links for delete
  to authenticated using (auth.uid() = user_id);

create index if not exists google_calendar_links_user_idx
  on public.google_calendar_links(user_id);
