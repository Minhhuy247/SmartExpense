-- SmartExpense V3: chạy trong SQL Editor. Không xoá dữ liệu V2.
begin;
create table if not exists public.profiles (id uuid primary key references auth.users on delete cascade, full_name text not null default '', created_at timestamptz default now());
create table if not exists public.categories (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade, name text not null, type text not null check(type in ('income','expense')), color text not null default '#66794B', created_at timestamptz default now());
create table if not exists public.transactions (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade, title text not null, category text not null, type text not null check(type in ('income','expense')), amount numeric(15,2) not null check(amount>0), transaction_date date not null, note text, created_at timestamptz default now());
create table if not exists public.budgets (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade, category text not null, amount numeric(15,2) not null check(amount>0), month date not null, note text, created_at timestamptz default now(), unique(user_id,category,month));
create table if not exists public.notifications (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade, title text not null, message text not null, type text not null default 'info' check(type in ('info','warning','success','custom')), is_read boolean not null default false, created_at timestamptz default now());
create table if not exists public.recurring_rules (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade, title text not null, category text not null, type text not null check(type in ('income','expense')), amount numeric(15,2) not null check(amount>0), day_of_month integer not null default 1 check(day_of_month between 1 and 28), active boolean not null default true, created_at timestamptz default now());
create table if not exists public.user_preferences (user_id uuid primary key references auth.users on delete cascade, alert_near boolean not null default true, alert_exceeded boolean not null default true, alert_percent integer not null default 80 check(alert_percent between 1 and 100), monthly_summary boolean not null default true);
create table if not exists public.automation_logs (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade, workflow_name text not null, status text not null, details jsonb, created_at timestamptz default now());
create table if not exists public.budget_alert_events (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade, category text not null, month date not null, severity text not null check(severity in ('80','100')), created_at timestamptz default now(), unique(user_id,category,month,severity));
create table if not exists public.monthly_reports (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade, month date not null, report jsonb not null, created_at timestamptz default now(), unique(user_id,month));
create table if not exists public.reminders (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade, title text not null, due_date date not null, note text, done boolean not null default false, created_at timestamptz default now());
alter table public.transactions add column if not exists automation_processed_at timestamptz;
alter table public.transactions add column if not exists occurrence_key text;
alter table public.budgets add column if not exists note text;
alter table public.notifications add column if not exists kind text not null default 'system';
alter table public.notifications add column if not exists event_key text;
alter table public.recurring_rules add column if not exists frequency text not null default 'monthly';
alter table public.recurring_rules add column if not exists start_date date;
alter table public.recurring_rules add column if not exists end_date date;
alter table public.recurring_rules add column if not exists next_run date;
alter table public.user_preferences add column if not exists anomaly_alert boolean not null default true;
alter table public.user_preferences add column if not exists reminder_alert boolean not null default true;
alter table public.user_preferences add column if not exists ai_enabled boolean not null default false;
alter table public.monthly_reports add column if not exists ai_note text;
alter table public.reminders add column if not exists notified_at timestamptz;
-- Quy tắc V2 bắt đầu từ kỳ sắp tới, không tạo ngược lịch sử.
update public.recurring_rules set next_run=case when day_of_month>=extract(day from (now() at time zone 'Asia/Ho_Chi_Minh'))
  then date_trunc('month',now() at time zone 'Asia/Ho_Chi_Minh')::date+day_of_month-1
  else (date_trunc('month',now() at time zone 'Asia/Ho_Chi_Minh')+interval '1 month')::date+day_of_month-1 end where next_run is null;
update public.recurring_rules set start_date=next_run where start_date is null;
alter table public.recurring_rules alter column start_date set not null;
alter table public.recurring_rules alter column next_run set not null;
do $$ begin
 if not exists(select 1 from pg_constraint where conname='se_v3_recurring_valid' and conrelid='public.recurring_rules'::regclass) then
  alter table public.recurring_rules add constraint se_v3_recurring_valid check(frequency in ('daily','weekly','monthly') and (end_date is null or end_date>=start_date) and next_run>=start_date) not valid;
 end if;
end $$;
create unique index if not exists se_v3_budget_unique on public.budgets(user_id,category,month);
create unique index if not exists se_v3_occurrence on public.transactions(user_id,occurrence_key);
create unique index if not exists se_v3_notification on public.notifications(user_id,event_key);
create index if not exists se_v3_tx_date on public.transactions(user_id,transaction_date desc);
create index if not exists se_v3_tx_queue on public.transactions(created_at) where automation_processed_at is null;
create index if not exists se_v3_reminder_due on public.reminders(due_date) where not done;
create index if not exists se_v3_recurring_due on public.recurring_rules(next_run) where active;
create index if not exists se_v3_notification_user on public.notifications(user_id,created_at desc);
-- Thay chính sách cũ bằng chính sách nhất quán, tự giới hạn qua auth.uid().
do $$
declare t text; p record; owner_column text;
begin
  foreach t in array array['profiles','categories','transactions','budgets','recurring_rules','user_preferences','reminders','notifications','automation_logs','budget_alert_events','monthly_reports'] loop
    execute format('alter table public.%I enable row level security',t);
    for p in select policyname from pg_policies where schemaname='public' and tablename=t loop
      execute format('drop policy %I on public.%I',p.policyname,t);
    end loop;
    execute format('revoke all on public.%I from anon, authenticated',t);
    execute format('grant all on public.%I to service_role',t);
    owner_column:=case when t='profiles' then 'id' else 'user_id' end;
    execute format('grant select on public.%I to authenticated',t);
    execute format('create policy v3_read on public.%I for select to authenticated using ((select auth.uid())=%I)',t,owner_column);
    if t in ('profiles','categories','transactions','budgets','recurring_rules','user_preferences','reminders') then
      execute format('grant insert,update,delete on public.%I to authenticated',t);
      execute format('create policy v3_write on public.%I for all to authenticated using ((select auth.uid())=%I) with check ((select auth.uid())=%I)',t,owner_column,owner_column);
    elsif t='notifications' then
      execute 'grant update(is_read),delete on public.notifications to authenticated';
      execute 'create policy v3_update on public.notifications for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id)';
      execute 'create policy v3_delete on public.notifications for delete to authenticated using ((select auth.uid())=user_id)';
    end if;
  end loop;
end $$;
-- Tài khoản được tạo qua Supabase Auth; không lưu mật khẩu trong bảng ứng dụng.
create or replace function public.se_v3_profile() returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into public.profiles(id,full_name) values(new.id,coalesce(new.raw_user_meta_data->>'full_name','')) on conflict(id) do nothing;
  return new;
end $$;
drop trigger if exists se_v3_new_user on auth.users;
create trigger se_v3_new_user after insert on auth.users for each row execute function public.se_v3_profile();
insert into public.profiles(id,full_name) select id,coalesce(raw_user_meta_data->>'full_name','') from auth.users on conflict(id) do nothing;
-- Lịch định kỳ: giữ ngày gốc, tháng ngắn dùng ngày cuối tháng.
create or replace function public.se_v3_next(p_date date,p_frequency text,p_anchor date) returns date language sql immutable set search_path='' as $$
select case p_frequency when 'daily' then p_date+1 when 'weekly' then p_date+7 else
  least((date_trunc('month',p_date)+interval '2 months - 1 day')::date,
        (date_trunc('month',p_date)+interval '1 month')::date+extract(day from p_anchor)::int-1) end
$$;
create or replace function public.se_v3_recurring() returns jsonb language plpgsql security definer set search_path='' as $$
declare r record; d date; today date:=(now() at time zone 'Asia/Ho_Chi_Minh')::date; n int:=0; i int; k text; inserted int;
begin
  for r in select * from public.recurring_rules where active and next_run<=today order by next_run limit 200 for update skip locked loop
    d:=r.next_run; i:=0;
    while d<=today and (r.end_date is null or d<=r.end_date) and i<90 loop
      k:='recurring:'||r.id||':'||d;
      insert into public.transactions(user_id,title,category,type,amount,transaction_date,occurrence_key)
      values(r.user_id,r.title,r.category,r.type,r.amount,d,k) on conflict(user_id,occurrence_key) do nothing;
      get diagnostics inserted=row_count;
      if inserted>0 then
        n:=n+1;
        insert into public.notifications(user_id,title,message,type,kind,event_key) values(r.user_id,'Giao dịch định kỳ',r.title||' · '||r.amount||' ₫','success','recurring',k) on conflict(user_id,event_key) do nothing;
      end if;
      d:=public.se_v3_next(d,r.frequency,r.start_date); i:=i+1;
    end loop;
    update public.recurring_rules set next_run=d,active=case when r.end_date is not null and d>r.end_date then false else active end where id=r.id;
  end loop;
  return jsonb_build_object('count',n);
end $$;
-- WF01: xử lý hàng đợi, ghi nhật ký. Chi lớn bất thường so với trung bình cùng danh mục (ít nhất 5 giao dịch cũ).
create or replace function public.se_v3_process() returns jsonb language plpgsql security definer set search_path='' as $$
declare r record; n int:=0; alerts int:=0; avg_amount numeric; samples int; enabled boolean;
begin
 for r in select * from public.transactions where automation_processed_at is null order by created_at,id limit 500 for update skip locked loop
  select coalesce((select anomaly_alert from public.user_preferences where user_id=r.user_id),true) into enabled;
  if enabled and r.type='expense' then
    select avg(amount),count(*) into avg_amount,samples from public.transactions
    where user_id=r.user_id and id<>r.id and type='expense' and category=r.category and transaction_date>=r.transaction_date-90 and transaction_date<r.transaction_date;
    if samples>=5 and r.amount>=avg_amount*3 then
      insert into public.notifications(user_id,title,message,type,kind,event_key) values(r.user_id,'Chi tiêu bất thường',r.title||' cao hơn ít nhất 3 lần mức trung bình danh mục trong 90 ngày trước.','warning','anomaly','anomaly:'||r.id) on conflict(user_id,event_key) do nothing;
      if found then alerts:=alerts+1; end if;
    end if;
  end if;
  update public.transactions set automation_processed_at=now() where id=r.id;
  insert into public.automation_logs(user_id,workflow_name,status,details) values(r.user_id,'WF01','success',jsonb_build_object('transaction_id',r.id));
  n:=n+1;
 end loop;
 return jsonb_build_object('count',n,'alerts',alerts);
end $$;
-- WF02: chỉ đánh giá tháng hiện tại; mỗi ngân sách/mỗi mức gửi một lần.
create or replace function public.se_v3_alert(p_level text) returns jsonb language plpgsql security definer set search_path='' as $$
declare b record; spent numeric; percent numeric; n int:=0; event_id uuid;
begin
 if p_level not in ('80','100') then raise exception 'invalid severity'; end if;
 for b in select bu.*,coalesce(p.alert_near,true) near_on,coalesce(p.alert_exceeded,true) over_on,coalesce(p.alert_percent,80) threshold
 from public.budgets bu left join public.user_preferences p on p.user_id=bu.user_id
 where bu.month=date_trunc('month',now() at time zone 'Asia/Ho_Chi_Minh')::date loop
   select coalesce(sum(amount),0) into spent from public.transactions where user_id=b.user_id and category=b.category and type='expense' and transaction_date>=b.month and transaction_date<(b.month+interval '1 month')::date;
   percent:=round(spent*100/nullif(b.amount,0),1);
   if (p_level='80' and b.near_on and percent>=b.threshold and percent<100) or (p_level='100' and b.over_on and percent>=100) then
     event_id:=null;
     insert into public.budget_alert_events(user_id,category,month,severity) values(b.user_id,b.category,b.month,p_level) on conflict(user_id,category,month,severity) do nothing returning id into event_id;
     if event_id is not null then
       insert into public.notifications(user_id,title,message,type,kind,event_key) values(b.user_id,case when p_level='100' then 'Đã chạm hoặc vượt ngân sách' else 'Sắp chạm ngân sách' end,b.category||': '||percent||'% hạn mức.','warning','budget','budget:'||event_id) on conflict(user_id,event_key) do nothing;
       insert into public.automation_logs(user_id,workflow_name,status,details) values(b.user_id,'WF02','success',jsonb_build_object('budget_id',b.id,'percent',percent,'severity',p_level)); n:=n+1;
     end if;
   end if;
 end loop;
 return jsonb_build_object('count',n);
end $$;
create or replace function public.se_v3_reminders() returns jsonb language plpgsql security definer set search_path='' as $$
declare r record; n int:=0;
begin
 for r in select rem.* from public.reminders rem left join public.user_preferences p on p.user_id=rem.user_id where not rem.done and rem.notified_at is null and rem.due_date<=(now() at time zone 'Asia/Ho_Chi_Minh')::date and coalesce(p.reminder_alert,true) limit 500 for update of rem skip locked loop
   insert into public.notifications(user_id,title,message,type,kind,event_key) values(r.user_id,'Nhắc nhở đến hạn',r.title||' · '||to_char(r.due_date,'DD/MM/YYYY'),'info','reminder','reminder:'||r.id||':'||r.due_date) on conflict(user_id,event_key) do nothing;
   update public.reminders set notified_at=now() where id=r.id;
   n:=n+1;
 end loop;
 return jsonb_build_object('count',n);
end $$;
-- WF03: báo cáo tháng đã kết thúc. Không ghi đè bản đã lưu, không gửi trùng.
create or replace function public.se_v3_reports() returns jsonb language plpgsql security definer set search_path='' as $$
declare u record; m date:=(date_trunc('month',now() at time zone 'Asia/Ho_Chi_Minh')-interval '1 month')::date; report_data jsonb; rid uuid; n int:=0;
begin
 for u in select distinct t.user_id from public.transactions t left join public.user_preferences p on p.user_id=t.user_id where t.transaction_date>=m and t.transaction_date<(m+interval '1 month')::date and coalesce(p.monthly_summary,true) loop
  select jsonb_build_object('month',m,'income',coalesce(sum(amount) filter(where type='income'),0),'expense',coalesce(sum(amount) filter(where type='expense'),0),'balance',coalesce(sum(case when type='income' then amount else -amount end),0),'transaction_count',count(*),'categories',(select coalesce(jsonb_agg(jsonb_build_object('category',category,'amount',total) order by total desc),'[]'::jsonb) from (select category,sum(amount) total from public.transactions where user_id=u.user_id and type='expense' and transaction_date>=m and transaction_date<(m+interval '1 month')::date group by category) c)) into report_data
  from public.transactions where user_id=u.user_id and transaction_date>=m and transaction_date<(m+interval '1 month')::date;
  rid:=null;
  insert into public.monthly_reports(user_id,month,report) values(u.user_id,m,report_data) on conflict(user_id,month) do nothing returning id into rid;
  if rid is not null then
   insert into public.notifications(user_id,title,message,type,kind,event_key) values(u.user_id,'Báo cáo tháng '||to_char(m,'MM/YYYY'),'Báo cáo thu chi đã sẵn sàng.','info','report','report:'||m) on conflict(user_id,event_key) do nothing;
   insert into public.automation_logs(user_id,workflow_name,status,details) values(u.user_id,'WF03','success',jsonb_build_object('month',m)); n:=n+1;
  end if;
 end loop;
 return jsonb_build_object('count',n,'month',m);
end $$;
-- RPC chỉ cho service_role; đóng quyền thực thi public mặc định.
do $$ declare f text; begin
 foreach f in array array['se_v3_profile()','se_v3_next(date,text,date)','se_v3_recurring()','se_v3_process()','se_v3_alert(text)','se_v3_reminders()','se_v3_reports()'] loop
  execute 'revoke all on function public.'||f||' from public, anon, authenticated';
  execute 'grant execute on function public.'||f||' to service_role';
 end loop;
end $$;
-- Khoá RPC V2 nếu còn tồn tại. Không xoá hàm hay dữ liệu cũ.
do $$ declare f record; begin
 for f in select p.oid::regprocedure as signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('se_process_transaction','se_budget_snapshot','se_create_budget_alert','se_monthly_snapshot','se_save_monthly_report') loop
  execute 'revoke all on function '||f.signature||' from public, anon, authenticated';
 end loop;
end $$;
commit;
notify pgrst,'reload schema';
