-- Migration: Memória de longo prazo do Bastian (Jarvis 1)
-- Permite ao Bastian lembrar fatos, preferências, metas e restrições do usuário
-- entre sessões e dispositivos, com RLS estrito por user_id.

create table if not exists public.user_memories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category text not null default 'geral',
  content text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_user_memories_user_created
  on public.user_memories (user_id, created_at desc);

alter table public.user_memories enable row level security;

grant select, insert, update, delete on table public.user_memories to authenticated;
grant all on table public.user_memories to service_role;

drop policy if exists "user_memories_select_own" on public.user_memories;
create policy "user_memories_select_own"
  on public.user_memories
  for select
  using (auth.uid() = user_id);

drop policy if exists "user_memories_insert_own" on public.user_memories;
create policy "user_memories_insert_own"
  on public.user_memories
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "user_memories_update_own" on public.user_memories;
create policy "user_memories_update_own"
  on public.user_memories
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "user_memories_delete_own" on public.user_memories;
create policy "user_memories_delete_own"
  on public.user_memories
  for delete
  using (auth.uid() = user_id);

-- Habilita Supabase Realtime para sincronizar memórias entre PC e celular (idempotente)
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'user_memories'
  ) then
    alter publication supabase_realtime add table public.user_memories;
  end if;
end $$;
