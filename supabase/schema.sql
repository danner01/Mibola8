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

-- ===================== Social: perfiles, amigos y parejas =====================

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null,
  nickname text,
  emoji text not null default '🎱',
  color text not null default '#2ee6a6',
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "profiles read" on public.profiles;
create policy "profiles read"
  on public.profiles for select to authenticated
  using (true);

drop policy if exists "profiles insert" on public.profiles;
create policy "profiles insert"
  on public.profiles for insert to authenticated
  with check (auth.uid() = id);

drop policy if exists "profiles update" on public.profiles;
create policy "profiles update"
  on public.profiles for update to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles (id) on delete cascade,
  addressee_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  constraint friendships_no_self check (requester_id <> addressee_id),
  constraint friendships_unique_pair unique (requester_id, addressee_id)
);

alter table public.friendships enable row level security;

drop policy if exists "friendships read" on public.friendships;
create policy "friendships read"
  on public.friendships for select to authenticated
  using (auth.uid() = requester_id or auth.uid() = addressee_id);

drop policy if exists "friendships insert" on public.friendships;
create policy "friendships insert"
  on public.friendships for insert to authenticated
  with check (auth.uid() = requester_id);

drop policy if exists "friendships update" on public.friendships;
create policy "friendships update"
  on public.friendships for update to authenticated
  using (auth.uid() = requester_id or auth.uid() = addressee_id)
  with check (auth.uid() = requester_id or auth.uid() = addressee_id);

drop policy if exists "friendships delete" on public.friendships;
create policy "friendships delete"
  on public.friendships for delete to authenticated
  using (auth.uid() = requester_id or auth.uid() = addressee_id);

create table if not exists public.partners (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  partner_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint partners_unique unique (owner_id, partner_id)
);

alter table public.partners enable row level security;

drop policy if exists "partners owner" on public.partners;
create policy "partners owner"
  on public.partners for all to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.friendships to authenticated;
grant select, insert, delete on public.partners to authenticated;

-- Perfil automático al registrarse (nombre = email sin dominio, editable luego).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name, emoji, color)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data->>'display_name', ''), split_part(new.email, '@', 1)),
    '🎱',
    '#2ee6a6'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Perfiles para las cuentas que ya existían.
insert into public.profiles (id, display_name, emoji, color)
select id,
       coalesce(nullif(raw_user_meta_data->>'display_name', ''), split_part(email, '@', 1)),
       '🎱',
       '#2ee6a6'
from auth.users
on conflict (id) do nothing;

-- Realtime para que las solicitudes de amistad lleguen en vivo.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'friendships'
  ) then
    alter publication supabase_realtime add table public.friendships;
  end if;
end $$;
