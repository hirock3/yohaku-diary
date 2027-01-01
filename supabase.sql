-- Supabaseの SQL Editor で一度だけ実行します。
create extension if not exists pgcrypto;

create table if not exists public.entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  entry_date date not null,
  title text not null check (char_length(title) between 1 and 120),
  body text not null check (char_length(body) > 0),
  mood text not null default '普通' check (mood in ('良い','普通','疲れた')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists entries_user_date_idx on public.entries (user_id, entry_date desc);
alter table public.entries enable row level security;
grant select, insert, update, delete on table public.entries to authenticated;

create policy "read own entries" on public.entries for select to authenticated using ((select auth.uid()) = user_id);
create policy "create own entries" on public.entries for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "update own entries" on public.entries for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "delete own entries" on public.entries for delete to authenticated using ((select auth.uid()) = user_id);

