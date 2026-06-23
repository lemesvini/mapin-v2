-- Mapin × Supabase: one-time backend setup.
--
-- WHY THIS EXISTS: the app talks to Supabase with the publishable (anon) key.
-- A diagnostic insert was rejected with 42501 "new row violates row-level
-- security policy", and reads returned [] (HTTP 200) — RLS is ON with no anon
-- policies. The `pin-images` Storage bucket also did not exist. This script
-- fixes all of that. There is NO auth in this app, so every policy is open
-- (anyone with the publishable key can read/insert — same trust level as the
-- key itself, which already ships in the client).
--
-- HOW TO RUN: Supabase dashboard → SQL Editor → paste this whole file → Run.
-- It is idempotent — safe to run more than once.

-- =========================================================================
-- 1) Row-Level Security policies: anon read + insert on the three tables.
-- =========================================================================

-- pins
alter table public.pins enable row level security;
drop policy if exists "mapin anon read pins"   on public.pins;
drop policy if exists "mapin anon insert pins" on public.pins;
create policy "mapin anon read pins"   on public.pins for select using (true);
create policy "mapin anon insert pins" on public.pins for insert with check (true);

-- comments
alter table public.comments enable row level security;
drop policy if exists "mapin anon read comments"   on public.comments;
drop policy if exists "mapin anon insert comments" on public.comments;
create policy "mapin anon read comments"   on public.comments for select using (true);
create policy "mapin anon insert comments" on public.comments for insert with check (true);

-- likes
alter table public.likes enable row level security;
drop policy if exists "mapin anon read likes"   on public.likes;
drop policy if exists "mapin anon insert likes" on public.likes;
create policy "mapin anon read likes"   on public.likes for select using (true);
create policy "mapin anon insert likes" on public.likes for insert with check (true);

-- =========================================================================
-- 2) Storage: create the public `pin-images` bucket + anon upload/read.
-- =========================================================================

insert into storage.buckets (id, name, public)
values ('pin-images', 'pin-images', true)
on conflict (id) do update set public = true;

drop policy if exists "mapin anon upload pin-images" on storage.objects;
drop policy if exists "mapin anon read pin-images"   on storage.objects;
create policy "mapin anon upload pin-images"
  on storage.objects for insert
  with check (bucket_id = 'pin-images');
create policy "mapin anon read pin-images"
  on storage.objects for select
  using (bucket_id = 'pin-images');

-- =========================================================================
-- 3) Realtime: publish row changes for pins / comments / likes.
--    (Wrapped so re-running ignores "already member of publication".)
-- =========================================================================

do $$ begin
  alter publication supabase_realtime add table public.pins;
exception when duplicate_object then null; end $$;

do $$ begin
  alter publication supabase_realtime add table public.comments;
exception when duplicate_object then null; end $$;

do $$ begin
  alter publication supabase_realtime add table public.likes;
exception when duplicate_object then null; end $$;
