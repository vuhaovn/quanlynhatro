-- Keep-alive: chống Supabase free tier pause (pause sau 7 ngày không có hoạt động DB)
-- Mỗi lần ping = 1 lệnh INSERT thật vào DB + lưu lịch sử để kiểm tra cron có chạy đều không.
-- Xem lịch sử: select * from keep_alive_log order by pinged_at desc limit 30;

create table if not exists public.keep_alive_log (
  id bigint generated always as identity primary key,
  source text not null,
  pinged_at timestamptz not null default now()
);

create index if not exists keep_alive_log_pinged_at_idx on public.keep_alive_log (pinged_at desc);

-- Bật RLS, không có policy → client không đọc/ghi trực tiếp được, chỉ qua function bên dưới
alter table public.keep_alive_log enable row level security;

create or replace function public.keep_alive_ping(p_source text default 'manual')
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  v_source text := left(coalesce(nullif(p_source, ''), 'manual'), 32);
  v_now timestamptz := now();
begin
  -- Chống spam: mỗi source tối đa 1 dòng / 5 phút
  if not exists (
    select 1 from keep_alive_log
    where source = v_source and pinged_at > v_now - interval '5 minutes'
  ) then
    insert into keep_alive_log (source, pinged_at) values (v_source, v_now);
  end if;

  -- Giữ log 90 ngày
  delete from keep_alive_log where pinged_at < v_now - interval '90 days';

  return v_now;
end;
$$;

revoke all on function public.keep_alive_ping(text) from public;
grant execute on function public.keep_alive_ping(text) to anon, authenticated;
