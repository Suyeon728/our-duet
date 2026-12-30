-- 우리둘: 새 Supabase 프로젝트 SQL Editor에서 한 번 실행합니다.
-- 이 파일에는 실제 이메일, 비밀번호, secret key를 저장하지 마세요.
begin;

create table if not exists public.duet_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  slot text not null unique check(slot in ('wife','husband'))
);
alter table public.duet_members enable row level security;
revoke all on public.duet_members from anon, authenticated;
grant select on public.duet_members to authenticated;
drop policy if exists duet_members_self on public.duet_members;
create policy duet_members_self on public.duet_members
  for select to authenticated using ((select auth.uid()) = user_id);

create table if not exists public.duet_records (
  id text primary key check(length(id) between 1 and 100),
  kind text not null check(kind in ('event','transaction','memo','budget')),
  visibility text not null default 'shared' check(visibility in ('shared','private')),
  data jsonb not null check(jsonb_typeof(data) = 'object'),
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  check(kind = 'event' or visibility = 'shared')
);
alter table public.duet_records enable row level security;
revoke all on public.duet_records from anon, authenticated;
grant select, delete on public.duet_records to authenticated;
-- 작성자와 생성 시간은 변경 불가. 삽입 시 서버에서 현재 계정 ID가 부여됨.
grant insert(id,kind,visibility,data) on public.duet_records to authenticated;
grant update(kind,visibility,data) on public.duet_records to authenticated;

drop policy if exists duet_rec_select on public.duet_records;
create policy duet_rec_select on public.duet_records for select to authenticated
using (
  exists(select 1 from public.duet_members m where m.user_id=(select auth.uid()))
  and (visibility='shared' or created_by=(select auth.uid()))
);
drop policy if exists duet_rec_insert on public.duet_records;
create policy duet_rec_insert on public.duet_records for insert to authenticated
with check (
  exists(select 1 from public.duet_members m where m.user_id=(select auth.uid()))
  and created_by=(select auth.uid())
);
drop policy if exists duet_rec_update on public.duet_records;
create policy duet_rec_update on public.duet_records for update to authenticated
using (
  exists(select 1 from public.duet_members m where m.user_id=(select auth.uid()))
  and (visibility='shared' or created_by=(select auth.uid()))
)
with check (
  exists(select 1 from public.duet_members m where m.user_id=(select auth.uid()))
  and (visibility='shared' or created_by=(select auth.uid()))
);
drop policy if exists duet_rec_delete on public.duet_records;
create policy duet_rec_delete on public.duet_records for delete to authenticated
using (
  exists(select 1 from public.duet_members m where m.user_id=(select auth.uid()))
  and (visibility='shared' or created_by=(select auth.uid()))
);

do $$
begin
  if exists (select 1 from pg_publication where pubname='supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname='supabase_realtime'
                     and schemaname='public' and tablename='duet_records') then
    alter publication supabase_realtime add table public.duet_records;
  end if;
end $$;
commit;

-- 1. Supabase Authentication > Users에서 부부 계정을 각각 생성하고
--    이메일 확인을 완료한 뒤, UUID를 복사합니다.
-- 2. 아래 두 줄을 SQL Editor에서 별도로 실행합니다 (실제 UUID로 교체).
-- insert into public.duet_members (user_id,slot) values
-- ('아내-계정-UUID','wife'), ('남편-계정-UUID','husband');
-- 계정 UUID 등 운영용 설정은 GitHub에 커밋하지 마세요.
