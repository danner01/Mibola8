-- MiBola8 · esquema para Supabase
-- Ejecutar en: Dashboard de Supabase → SQL Editor → New query → Run

create table if not exists public.league_state (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.league_state enable row level security;

-- Cada usuario solo puede leer y escribir su propia liga.
drop policy if exists "league_state read" on public.league_state;
create policy "league_state read"
  on public.league_state for select
  using (auth.uid() = user_id);

drop policy if exists "league_state insert" on public.league_state;
create policy "league_state insert"
  on public.league_state for insert
  with check (auth.uid() = user_id);

drop policy if exists "league_state update" on public.league_state;
create policy "league_state update"
  on public.league_state for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "league_state delete" on public.league_state;
create policy "league_state delete"
  on public.league_state for delete
  using (auth.uid() = user_id);

-- Realtime: propaga los cambios a los demás dispositivos del mismo usuario.
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'league_state'
  ) then
    alter publication supabase_realtime add table public.league_state;
  end if;
end $$;
