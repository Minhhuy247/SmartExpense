import test from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
const schema = await readFile(new URL("../supabase/00_CAI_DAT_V3.sql", import.meta.url),"utf8");
const update = await readFile(new URL("../supabase/01_THONG_BAO_TUC_THI.sql", import.meta.url),"utf8");
test("Cảnh báo tức thì: lưu giao dịch/ngân sách, chống trùng WF02, phân quyền, tùy chọn và tháng", async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role bypassrls; create schema auth; create table auth.users(id uuid primary key,raw_user_meta_data jsonb); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to authenticated; grant execute on function auth.uid() to authenticated;`);
    await db.exec(schema);
    await db.exec(update);
    await db.exec(update);
    const a = "11111111-1111-4111-8111-111111111111", b="22222222-2222-4222-8222-222222222222";
    const month="date_trunc('month',now() at time zone 'Asia/Ho_Chi_Minh')::date";
    await db.exec(`insert into auth.users values('${a}','{}'),('${b}','{}');
      insert into public.budgets(user_id,category,amount,month) values
      ('${a}','Đi lại',100000,${month}),('${b}','Đi lại',100000,${month}),
      ('${a}','Học tập',100000,${month}),('${a}','Khác',100000,${month}-interval '1 month');`);
    await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub','${a}',false)`);
    const count = async (category) => (await db.query("select count(*)::int as n from public.notifications where kind='budget' and message like $1", [category+":%"])).rows[0].n;
    const add = async (category, amount, title="Test") => db.query(`insert into public.transactions(user_id,title,category,type,amount,transaction_date) values('${a}',$1,$2,'expense',$3,${month})`,[title,category,amount]);
    await add("Đi lại",45000);
    assert.equal(await count("Đi lại"),0);
    await add("Đi lại",40000);
    assert.equal(await count("Đi lại"),1);
    await add("Đi lại",35000);
    assert.equal(await count("Đi lại"),2);
    await add("Đi lại",10000);
    assert.equal(await count("Đi lại"),2);
    await add("Học tập",45000,"change");
    await db.exec("update public.transactions set amount=120000 where title='change'");
    assert.equal(await count("Học tập"),1);
    await add("Hóa đơn",120000);
    await db.exec(`insert into public.budgets(user_id,category,amount,month) values('${a}','Hóa đơn',100000,${month})`);
    assert.equal(await count("Hóa đơn"),1);
    await add("Hóa đơn",10000);
    assert.equal(await count("Hóa đơn"),1);
    // Khi giảm hạn mức, cảnh báo cũng được tạo ngay.
    await add("Mua sắm",60000);
    await db.exec(`insert into public.budgets(user_id,category,amount,month) values('${a}','Mua sắm',100000,${month}); update public.budgets set amount=50000 where category='Mua sắm'`);
    assert.equal(await count("Mua sắm"),1);
    await db.exec(`update public.user_preferences set alert_near=false,alert_exceeded=false where user_id='${a}'; insert into public.user_preferences(user_id,alert_near,alert_exceeded) values('${a}',false,false) on conflict(user_id) do nothing; insert into public.budgets(user_id,category,amount,month) values('${a}','Tắt',100000,${month});`);
    await add("Tắt",150000);
    assert.equal(await count("Tắt"),0);
    await db.exec(`insert into public.transactions(user_id,title,category,type,amount,transaction_date) values('${a}','Lịch sử','Khác','expense',150000,${month}-interval '1 month')`);
    assert.equal(await count("Khác"),0);
    await assert.rejects(()=>db.exec(`select public.se_v3_alert_one('${b}','Đi lại',${month},null,'test')`));
    await db.exec("reset role; set role service_role");
    const wf = async lev => (await db.query("select public.se_v3_alert($1) as r",[lev])).rows[0].r.count;
    assert.equal(await wf("80"),0);
    assert.equal(await wf("100"),0);
    assert.equal((await db.query("select count(*)::int as n from public.notifications where user_id=$1",[b])).rows[0].n,0);
    assert.equal((await db.query("select count(*)::int as n from public.automation_logs where workflow_name='WF02' and details->>'source'='transaction'")).rows[0].n,3);
  } finally { await db.close(); }
});
