-- 우리둘 v2.1: 개인 할 일을 서버에서 비공개로 강제. Supabase SQL Editor에서 실행.
-- 기존 개인 할 일은 담당자 계정 소유의 비공개 기록으로 변경.
-- 기존 공동 할 일은 공유로 유지. 삭제되는 기록은 없음.
begin;

-- 기존 "일정만 비공개 허용" 규칙을 찾아 새 규칙으로 교체.
-- 제약조건의 이름이 다른 환경도 처리함.
do $$
declare rec record;
begin
  for rec in
    select conname from pg_constraint
    where conrelid = 'public.duet_records'::regclass
      and contype='c'
      and conname <> 'duet_records_visibility_v21_ck'
      and pg_get_constraintdef(oid) like '%kind%'
      and pg_get_constraintdef(oid) like '%visibility%'
      and pg_get_constraintdef(oid) like '%event%'
      and pg_get_constraintdef(oid) like '%shared%'
      and pg_get_constraintdef(oid) not like '%task%'
  loop
    execute format('alter table public.duet_records drop constraint %I',rec.conname);
  end loop;
end $$;
alter table public.duet_records drop constraint if exists duet_records_visibility_v21_ck;

-- 기존 할 일은 담당자 기준으로 소유권과 공개 범위를 맞춤.
update public.duet_records r
set visibility='private', created_by=m.user_id
from public.duet_members m
where r.kind='memo' and r.data->>'mode'='task'
  and r.data->>'assignee'=m.slot
  and (r.visibility<>'private' or r.created_by<>m.user_id);

update public.duet_records
set visibility='shared'
where kind='memo' and data->>'mode'='task' and data->>'assignee'='both'
  and visibility<>'shared';

-- 개인 할 일은 반드시 private, 공동 할 일은 반드시 shared.
-- 다른 메모, 가계부, 데이트 기록 및 설정은 공유 유지.
alter table public.duet_records add constraint duet_records_visibility_v21_ck
check (
  case when kind='memo' and data->>'mode'='task' then
    coalesce(
       (data->>'assignee'='both' and visibility='shared')
       or (data->>'assignee' in ('wife','husband') and visibility='private'),
       false
    )
  else (kind='event' or visibility='shared')
  end
);

-- private 할 일의 담당자는 해당 기록을 소유한 실제 로그인 계정과 동일해야 함.
create or replace function public.duet_validate_task_owner_v21()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.kind='memo' and new.data->>'mode'='task' and new.visibility='private' then
    if not exists (
      select 1 from public.duet_members m
      where m.user_id=new.created_by and m.slot=(new.data->>'assignee')
    ) then
      raise exception '개인 할 일은 담당자 자신의 계정에서만 저장할 수 있습니다.'
        using errcode='23514';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.duet_validate_task_owner_v21() from public, anon, authenticated;
drop trigger if exists duet_validate_task_owner_v21_tr on public.duet_records;
create trigger duet_validate_task_owner_v21_tr before insert or update
on public.duet_records for each row execute function public.duet_validate_task_owner_v21();

-- 기존 RLS 정책 보존: private 기록은 created_by 본인만 select/update/delete 가능.
alter table public.duet_records enable row level security;

-- DB가 직접 개인 할 일의 계정 일치 여부도 확인합니다.
-- 기존 접근 허용 정책과 AND로 결합되는 restrictive policy입니다.
drop policy if exists duet_task_private_guard_v22 on public.duet_records;
create policy duet_task_private_guard_v22
  on public.duet_records as restrictive
  for all to authenticated
  using (
    kind <> 'memo' or data->>'mode' is distinct from 'task'
    or (visibility='shared' and data->>'assignee'='both')
    or (visibility='private' and created_by=(select auth.uid())
        and exists (
          select 1 from public.duet_members m
          where m.user_id=(select auth.uid())
            and m.slot=(duet_records.data->>'assignee')
        ))
  )
  with check (
    kind <> 'memo' or data->>'mode' is distinct from 'task'
    or (visibility='shared' and data->>'assignee'='both')
    or (visibility='private' and created_by=(select auth.uid())
        and exists (
          select 1 from public.duet_members m
          where m.user_id=(select auth.uid())
            and m.slot=(duet_records.data->>'assignee')
        ))
  );
commit;

-- 실제 계정으로 접속하여 개인 할 일의 비공개와 공동 할 일 공유를 확인하세요.
