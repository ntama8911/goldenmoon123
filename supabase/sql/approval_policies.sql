-- username unique + approved column
alter table public.profiles add column if not exists approved boolean not null default false;
create unique index if not exists uq_profiles_username on public.profiles(username);

-- RLS policies using existing is_admin(uuid)
alter table public.profiles enable row level security;

drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles
for select using (id = auth.uid());

drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles
for update using (id = auth.uid())
with check (id = auth.uid());

drop policy if exists profiles_admin_update on public.profiles;
create policy profiles_admin_update on public.profiles
for update using (public.is_admin(auth.uid()))
with check (true);

-- trigger to block approved change by non-admin
create or replace function public.profiles_block_approved_change()
returns trigger language plpgsql as $$
begin
  if new.approved is distinct from old.approved and not public.is_admin(auth.uid()) then
    raise exception 'Only admin can change approved';
  end if;
  return new;
end; $$;

drop trigger if exists trg_profiles_block_approved_change on public.profiles;
create trigger trg_profiles_block_approved_change
before update on public.profiles
for each row execute function public.profiles_block_approved_change();
