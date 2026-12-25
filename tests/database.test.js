import test from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
const sql = await readFile(
  new URL("../supabase/00_CAI_DAT_V3.sql", import.meta.url),
  "utf8",
);
test("SQL V3: migration lặp, RLS, 3 workflow, lịch tháng và không gửi trùng", async () => {
  const db = new PGlite();
  await db.exec(
    `create role anon; create role authenticated; create role service_role bypassrls; create schema auth; create table auth.users(id uuid primary key,raw_user_meta_data jsonb); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to authenticated; grant execute on function auth.uid() to authenticated;`,
  );
  await db.exec(sql);
  await db.exec(sql);
  await db.exec(`insert into auth.users values('11111111-1111-4111-8111-111111111111','{"full_name":"A"}'),('22222222-2222-4222-8222-222222222222','{"full_name":"B"}');
 insert into public.transactions(user_id,title,category,type,amount,transaction_date) values
 ('11111111-1111-4111-8111-111111111111','A','Ăn uống','expense',95000,date_trunc('month',now())::date),
 ('22222222-2222-4222-8222-222222222222','B','Ăn uống','expense',40000,date_trunc('month',now())::date),
 ('11111111-1111-4111-8111-111111111111','Kỳ trước','Ăn uống','expense',20000,(date_trunc('month',now())-interval '1 month')::date);
 insert into public.budgets(user_id,category,amount,month) values('11111111-1111-4111-8111-111111111111','Ăn uống',100000,date_trunc('month',now())::date);
 insert into public.recurring_rules(user_id,title,category,type,amount,frequency,start_date,next_run,end_date) values('11111111-1111-4111-8111-111111111111','Định kỳ','Ăn uống','expense',10000,'monthly',(now() at time zone 'Asia/Ho_Chi_Minh')::date,(now() at time zone 'Asia/Ho_Chi_Minh')::date,(now() at time zone 'Asia/Ho_Chi_Minh')::date);
 insert into public.reminders(user_id,title,due_date) values('11111111-1111-4111-8111-111111111111','Nhắc',(now() at time zone 'Asia/Ho_Chi_Minh')::date);`);
  const rpc = async (s) => (await db.query("select " + s + " as r")).rows[0].r;
  assert.equal((await rpc("public.se_v3_alert('80')")).count, 1);
  assert.equal((await rpc("public.se_v3_alert('80')")).count, 0);
  assert.equal((await rpc("public.se_v3_recurring()")).count, 1);
  assert.equal((await rpc("public.se_v3_recurring()")).count, 0);
  assert.equal((await rpc("public.se_v3_alert('100')")).count, 1);
  assert.equal((await rpc("public.se_v3_alert('100')")).count, 0);
  assert.equal((await rpc("public.se_v3_process()")).count, 4);
  assert.equal((await rpc("public.se_v3_process()")).count, 0);
  assert.equal((await rpc("public.se_v3_reminders()")).count, 1);
  assert.equal((await rpc("public.se_v3_reminders()")).count, 0);
  assert.equal((await rpc("public.se_v3_reports()")).count, 1);
  assert.equal((await rpc("public.se_v3_reports()")).count, 0);
  assert.equal(
    (
      await db.query(
        "select public.se_v3_next('2024-02-29','monthly','2024-01-31')::text as d",
      )
    ).rows[0].d,
    "2024-03-31",
  );
  await db.exec(
    "set role authenticated; select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false)",
  );
  assert.equal(
    (await db.query("select count(*)::int as n from public.transactions"))
      .rows[0].n,
    3,
  );
  assert.equal(
    (
      await db.query(
        "select count(*)::int as n from public.transactions where user_id='22222222-2222-4222-8222-222222222222'",
      )
    ).rows[0].n,
    0,
  );
  await assert.rejects(() =>
    db.exec(
      "insert into public.transactions(user_id,title,category,type,amount,transaction_date) values('22222222-2222-4222-8222-222222222222','bad','Ăn uống','expense',1,current_date)",
    ),
  );
  await assert.rejects(() => db.exec("select public.se_v3_recurring()"));
  await db.close();
});
