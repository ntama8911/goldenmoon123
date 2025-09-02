create index if not exists idx_events_source_id on public.events(source_id);
create index if not exists idx_events_commence_time on public.events(commence_time);
create index if not exists idx_bets_user on public.bets(user_id);
create index if not exists idx_bets_event on public.bets(event_id);
create index if not exists idx_bets_status on public.bets(status);

create or replace view public.view_all_bets as
  select b.*, e.home_team, e.away_team, e.commence_time
  from public.bets b
  left join public.events e on e.id = b.event_id;

create or replace view public.view_user_bets as
  select * from public.view_all_bets where user_id = auth.uid();

alter table public.events enable row level security;
alter table public.bets enable row level security;
alter table public.profiles enable row level security;

do $$ begin
  if not exists (select 1 from pg_policies where polname='events_select_all') then
    create policy events_select_all on public.events for select using (true);
  end if;
end $$;
