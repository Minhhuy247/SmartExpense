-- SmartExpense V3: cảnh báo ngân sách tức thì + Realtime, không xóa dữ liệu.
-- Chạy sau 00_CAI_DAT_V3.sql đã cài. Có thể chạy lại an toàn.
begin;

-- Dùng cùng quy tắc và khóa chống trùng cho sự kiện tức thì và WF02.
create or replace function public.se_v3_alert_one(
  p_user uuid, p_category text, p_month date, p_level text, p_origin text
) returns integer language plpgsql security definer set search_path='' as $$
declare b record; spent numeric; percent numeric; v_severity text; event_id uuid;
begin
  if p_month <> date_trunc('month',now() at time zone 'Asia/Ho_Chi_Minh')::date then
    return 0;
  end if;
  -- Khóa theo ngân sách để hai giao dịch đến cùng lúc được đánh giá tuần tự.
  select bu.*, coalesce(p.alert_near,true) near_on,
    coalesce(p.alert_exceeded,true) over_on, coalesce(p.alert_percent,80) threshold
    into b
    from public.budgets bu left join public.user_preferences p on p.user_id=bu.user_id
    where bu.user_id=p_user and bu.category=p_category and bu.month=p_month
    for update of bu;
  if not found then return 0; end if;

  select coalesce(sum(amount),0) into spent
    from public.transactions
    where user_id=p_user and category=p_category and type='expense'
      and transaction_date>=p_month and transaction_date<(p_month+interval '1 month')::date;
  percent:=round(spent*100/nullif(b.amount,0),1);
  if percent>=100 and b.over_on then v_severity:='100';
  elsif percent>=b.threshold and percent<100 and b.near_on then v_severity:='80';
  else return 0; end if;
  if p_level is not null and p_level<>v_severity then return 0; end if;

  insert into public.budget_alert_events(user_id,category,month,severity)
    values(p_user,p_category,p_month,v_severity)
    on conflict(user_id,category,month,severity) do nothing returning id into event_id;
  if event_id is null then return 0; end if;
  insert into public.notifications(user_id,title,message,type,kind,event_key)
    values(p_user,case when v_severity='100' then 'Đã chạm hoặc vượt ngân sách' else 'Sắp chạm ngân sách' end,
      p_category||': '||percent||'% hạn mức.','warning','budget','budget:'||event_id)
    on conflict(user_id,event_key) do nothing;
  insert into public.automation_logs(user_id,workflow_name,status,details)
    values(p_user,'WF02','success',jsonb_build_object(
      'budget_id',b.id,'percent',percent,'severity',v_severity,'source',p_origin));
  return 1;
end $$;

-- Giữ nguyên chữ ký RPC mà 12 node WF02 đang dùng.
create or replace function public.se_v3_alert(p_level text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare b record; n int:=0;
begin
  if p_level is null or p_level not in ('80','100') then raise exception 'invalid severity'; end if;
  for b in select user_id,category,month from public.budgets
    where month=date_trunc('month',now() at time zone 'Asia/Ho_Chi_Minh')::date
    order by user_id,category,month loop
    n:=n+public.se_v3_alert_one(b.user_id,b.category,b.month,p_level,'scheduled');
  end loop;
  return jsonb_build_object('count',n);
end $$;

-- Statement triggers xử lý mỗi danh mục đúng một lần khi nhập nhiều giao dịch.
create or replace function public.se_v3_alert_tx_changed()
returns trigger language plpgsql security definer set search_path='' as $$
declare r record; m date:=date_trunc('month',now() at time zone 'Asia/Ho_Chi_Minh')::date;
begin
  if tg_op='UPDATE' then
    for r in select distinct n.user_id,n.category from new_rows n join old_rows o on o.id=n.id
      where n.type='expense' and n.transaction_date>=m and n.transaction_date<(m+interval '1 month')::date
        and (n.user_id,n.category,n.type,n.amount,n.transaction_date)
          is distinct from (o.user_id,o.category,o.type,o.amount,o.transaction_date)
      order by n.user_id,n.category loop
      perform public.se_v3_alert_one(r.user_id,r.category,m,null,'transaction');
    end loop;
  else
    for r in select distinct n.user_id,n.category from new_rows n
      where n.type='expense' and n.transaction_date>=m and n.transaction_date<(m+interval '1 month')::date
      order by n.user_id,n.category loop
      perform public.se_v3_alert_one(r.user_id,r.category,m,null,'transaction');
    end loop;
  end if;
  return null;
end $$;
create or replace function public.se_v3_alert_budget_changed()
returns trigger language plpgsql security definer set search_path='' as $$
declare r record; m date:=date_trunc('month',now() at time zone 'Asia/Ho_Chi_Minh')::date;
begin
  for r in select distinct user_id,category,month from new_rows where month=m
    order by user_id,category,month loop
    perform public.se_v3_alert_one(r.user_id,r.category,r.month,null,'budget');
  end loop;
  return null;
end $$;

drop trigger if exists se_v3_alert_tx_insert on public.transactions;
create trigger se_v3_alert_tx_insert after insert on public.transactions
  referencing new table as new_rows for each statement execute function public.se_v3_alert_tx_changed();
drop trigger if exists se_v3_alert_tx_update on public.transactions;
create trigger se_v3_alert_tx_update after update on public.transactions
  referencing old table as old_rows new table as new_rows
  for each statement execute function public.se_v3_alert_tx_changed();
drop trigger if exists se_v3_alert_budget_insert on public.budgets;
create trigger se_v3_alert_budget_insert after insert on public.budgets
  referencing new table as new_rows for each statement execute function public.se_v3_alert_budget_changed();
drop trigger if exists se_v3_alert_budget_update on public.budgets;
create trigger se_v3_alert_budget_update after update on public.budgets
  referencing new table as new_rows for each statement execute function public.se_v3_alert_budget_changed();

revoke all on function public.se_v3_alert_one(uuid,text,date,text,text) from public,anon,authenticated,service_role;
revoke all on function public.se_v3_alert_tx_changed() from public,anon,authenticated,service_role;
revoke all on function public.se_v3_alert_budget_changed() from public,anon,authenticated,service_role;
revoke all on function public.se_v3_alert(text) from public,anon,authenticated;
grant execute on function public.se_v3_alert(text) to service_role;

-- RLS/SELECT theo user_id của bảng notifications đã có từ V3, giữ nguyên.
do $$ begin
  if exists(select 1 from pg_publication where pubname='supabase_realtime')
    and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime'
      and schemaname='public' and tablename='notifications') then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;
commit;
notify pgrst,'reload schema';
