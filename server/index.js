import express from "express";
import { timingSafeEqual } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { existsSync } from "node:fs";
import { client, service, configured, result, all } from "./db.js";
import * as v from "./validation.js";
import {
  summary,
  categoriesFor,
  dateOK,
  transactionKey,
  TODAY,
} from "../shared/finance.js";
import { extract, insights, aiReady } from "./ai.js";

const app = express(),
  root = fileURLToPath(new URL("../", import.meta.url));
app.disable("x-powered-by");
app.use(express.json({ limit: "1mb" }));
app.use((req, res, next) => {
  res.set({
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "same-origin",
    "X-Frame-Options": "DENY",
  });
  if (req.path.startsWith("/api")) res.set("Cache-Control", "no-store");
  next();
});
app.get("/api/config", async (_, res) =>
  res.json({
    configured: configured(),
    url: configured() ? process.env.SUPABASE_URL : null,
    key: configured() ? process.env.SUPABASE_ANON_KEY : null,
    aiAvailable: await aiReady(),
  }),
);
app.get("/api/health", (_, res) =>
  res.json({ ok: true, configured: configured() }),
);
const autoToken = (req, res, next) => {
  const expected = process.env.AUTOMATION_TOKEN || "",
    given = (req.get("Authorization") || "").replace(/^Bearer /, "");
  if (
    expected.length < 32 ||
    Buffer.byteLength(given) !== Buffer.byteLength(expected) ||
    !timingSafeEqual(Buffer.from(given), Buffer.from(expected))
  )
    return next(new v.HttpError(401, "Tác vụ không được xác thực."));
  next();
};
const jobs = {
  recurring: ["se_v3_recurring", {}],
  transactions: ["se_v3_process", {}],
  near: ["se_v3_alert", { p_level: "80" }],
  over: ["se_v3_alert", { p_level: "100" }],
  reminders: ["se_v3_reminders", {}],
  reports: ["se_v3_reports", {}],
};
async function eligibleReports(db) {
  const [reports, prefs] = await Promise.all([
    all(db, "monthly_reports", (q) => q.is("ai_note", null)),
    all(db, "user_preferences", (q) =>
      q.eq("ai_enabled", true).eq("monthly_summary", true),
    ),
  ]);
  const allowed = new Set(prefs.map((p) => p.user_id));
  return reports
    .filter((r) => allowed.has(r.user_id))
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
}
app.post("/api/automation/check", autoToken, async (req, res) => {
  result(await service().from("profiles").select("id").limit(1));
  res.json({ ok: true, count: 0, today: TODAY() });
});
app.post("/api/automation/:job", autoToken, async (req, res) => {
  const db = service(),
    job = req.params.job;
  if (jobs[job]) {
    const [fn, args] = jobs[job];
    return res.json({ ok: true, ...result(await db.rpc(fn, args)) });
  }
  if (job === "report-ai") {
    if (!(await aiReady()))
      return res.json({ ok: true, count: 0, skipped: "Ollama chưa sẵn sàng" });
    const reports = await eligibleReports(db);
    let count = 0,
      errors = 0;
    for (const r of reports.slice(0, 1)) {
      try {
        const notes = await insights(r.report);
        result(
          await db
            .from("monthly_reports")
            .update({ ai_note: notes.join("\n") })
            .eq("id", r.id)
            .is("ai_note", null),
        );
        count++;
      } catch (e) {
        errors++;
        break;
      }
    }
    return res.json({ ok: true, count, errors });
  }
  if (job === "report-status") {
    return res.json({ ok: true, count: (await eligibleReports(db)).length });
  }
  if (job === "queue") {
    const { count, error } = await db
      .from("transactions")
      .select("id", { count: "exact", head: true })
      .is("automation_processed_at", null);
    result({ error });
    return res.json({ ok: true, count: count || 0 });
  }
  if (job === "audit") {
    const { count, error } = await db
      .from("automation_logs")
      .select("id", { count: "exact", head: true })
      .gte("created_at", TODAY() + "T00:00:00+07:00");
    result({ error });
    return res.json({ ok: true, count: count || 0 });
  }
  throw new v.HttpError(404, "Không có tác vụ.");
});
// Không tin user_id từ frontend; xác thực JWT với Supabase rồi dùng client có RLS.
app.use("/api", async (req, res, next) => {
  const token = req.get("Authorization")?.match(/^Bearer (.+)$/)?.[1];
  if (!token) throw new v.HttpError(401, "Vui lòng đăng nhập.");
  const db = client(token),
    { data, error } = await db.auth.getUser(token);
  if (error || !data.user)
    throw new v.HttpError(401, "Phiên đăng nhập hết hạn.");
  req.db = db;
  req.uid = data.user.id;
  next();
});
const owned = (req, table) =>
  all(req.db, table, (q) => q.eq("user_id", req.uid));
app.get("/api/data", async (req, res) => {
  const tables = [
    "transactions",
    "budgets",
    "categories",
    "notifications",
    "recurring_rules",
    "reminders",
    "monthly_reports",
    "automation_logs",
  ];
  const data = Object.fromEntries(
    await Promise.all(tables.map(async (t) => [t, await owned(req, t)])),
  );
  data.profile = result(
    await req.db
      .from("profiles")
      .select("full_name")
      .eq("id", req.uid)
      .maybeSingle(),
  ) || { full_name: "" };
  data.preferences = result(
    await req.db
      .from("user_preferences")
      .select("*")
      .eq("user_id", req.uid)
      .maybeSingle(),
  ) || {
    alert_near: true,
    alert_exceeded: true,
    alert_percent: 80,
    monthly_summary: true,
    anomaly_alert: true,
    reminder_alert: true,
    ai_enabled: false,
  };
  for (const key of [
    "transactions",
    "notifications",
    "monthly_reports",
    "automation_logs",
  ])
    data[key].sort((a, b) =>
      (b.transaction_date || b.created_at || "").localeCompare(
        a.transaction_date || a.created_at || "",
      ),
    );
  res.json(data);
});
async function getSummary(req) {
  const { from, to } = req.query;
  if (
    !dateOK(from) ||
    !dateOK(to) ||
    from > to ||
    (Date.parse(to) - Date.parse(from)) / 86400000 > 366
  )
    throw new v.HttpError(400, "Khoảng thời gian không hợp lệ (tối đa 1 năm).");
  const [t, b] = await Promise.all([
    owned(req, "transactions"),
    owned(req, "budgets"),
  ]);
  return summary(t, b, from, to);
}
app.get("/api/summary", async (req, res) => res.json(await getSummary(req)));
const validators = {
  transactions: v.transaction,
  budgets: v.budget,
  categories: v.category,
  recurring_rules: v.recurring,
  reminders: v.reminder,
};
function resource(req) {
  const t = req.params.table;
  if (!validators[t]) throw new v.HttpError(404, "Không tìm thấy chức năng.");
  return t;
}
async function find(req, t) {
  if (!v.idOK(req.params.id)) throw new v.HttpError(400, "Mã không hợp lệ.");
  return result(
    await req.db
      .from(t)
      .select("*")
      .eq("id", req.params.id)
      .eq("user_id", req.uid)
      .single(),
  );
}
async function validCategory(req, row) {
  if (!row.category) return;
  const [custom, tx] = await Promise.all([
    owned(req, "categories"),
    owned(req, "transactions"),
  ]);
  const type = row.type || "expense";
  if (
    !categoriesFor({ categories: custom, transactions: tx }, type).some(
      (c) => c.name === row.category,
    )
  )
    throw new v.HttpError(400, "Danh mục không hợp lệ.");
}
async function categoryUse(req, row) {
  const [tx, bu, ru] = await Promise.all(
    ["transactions", "budgets", "recurring_rules"].map((t) => owned(req, t)),
  );
  return (
    tx.some((t) => t.category === row.name && t.type === row.type) ||
    ru.some((t) => t.category === row.name && t.type === row.type) ||
    (row.type === "expense" && bu.some((t) => t.category === row.name))
  );
}
async function categoryDuplicate(req, row, id) {
  const cs = await owned(req, "categories");
  if (
    categoriesFor({ categories: cs.filter((c) => c.id !== id) }, row.type).some(
      (c) =>
        c.name.toLocaleLowerCase("vi") === row.name.toLocaleLowerCase("vi"),
    )
  )
    throw new v.HttpError(409, "Danh mục đã tồn tại.");
}
app.post("/api/rows/:table", async (req, res) => {
  const t = resource(req),
    row = validators[t](req.body);
  await validCategory(req, row);
  if (t === "categories") await categoryDuplicate(req, row);
  res.status(201).json(
    result(
      await req.db
        .from(t)
        .insert({ ...row, user_id: req.uid })
        .select()
        .single(),
    ),
  );
});
app.put("/api/rows/:table/:id", async (req, res) => {
  const t = resource(req),
    old = await find(req, t),
    row = validators[t](req.body, old);
  await validCategory(req, row);
  if (t === "categories") {
    if (row.name !== old.name || row.type !== old.type) {
      if (await categoryUse(req, old))
        throw new v.HttpError(
          409,
          "Danh mục đang được sử dụng; chỉ có thể đổi màu.",
        );
      await categoryDuplicate(req, row, old.id);
    }
  }
  res.json(
    result(
      await req.db
        .from(t)
        .update(row)
        .eq("id", old.id)
        .eq("user_id", req.uid)
        .select()
        .single(),
    ),
  );
});
app.delete("/api/rows/:table/:id", async (req, res) => {
  const t = resource(req),
    old = await find(req, t);
  if (t === "categories" && (await categoryUse(req, old)))
    throw new v.HttpError(409, "Danh mục đang được sử dụng.");
  result(await req.db.from(t).delete().eq("id", old.id).eq("user_id", req.uid));
  res.json({ ok: true });
});
app.post("/api/transactions/batch", async (req, res) => {
  if (
    !Array.isArray(req.body.items) ||
    !req.body.items.length ||
    req.body.items.length > 500
  )
    throw new v.HttpError(400, "Chọn từ 1 đến 500 giao dịch.");
  const items = req.body.items.map(v.transaction),
    [tx, cs] = await Promise.all([
      owned(req, "transactions"),
      owned(req, "categories"),
    ]);
  const cats = categoriesFor({ categories: cs, transactions: tx });
  const keys = new Set(tx.map(transactionKey)),
    rows = [];
  let skipped = 0;
  for (const t of items) {
    if (!cats.some((c) => c.name === t.category && c.type === t.type))
      throw new v.HttpError(400, "Danh mục không hợp lệ: " + t.category);
    const k = transactionKey(t);
    if (req.body.skipDuplicates !== false && keys.has(k)) {
      skipped++;
      continue;
    }
    keys.add(k);
    rows.push({ ...t, user_id: req.uid });
  }
  if (rows.length) result(await req.db.from("transactions").insert(rows));
  res.json({ count: rows.length, skipped });
});
app.put("/api/profile", async (req, res) =>
  res.json(
    result(
      await req.db
        .from("profiles")
        .upsert({ id: req.uid, ...v.profile(req.body) })
        .select()
        .single(),
    ),
  ),
);
app.put("/api/preferences", async (req, res) =>
  res.json(
    result(
      await req.db
        .from("user_preferences")
        .upsert({ user_id: req.uid, ...v.preferences(req.body) })
        .select()
        .single(),
    ),
  ),
);
app.patch("/api/notifications", async (req, res) => {
  let q = req.db
    .from("notifications")
    .update({ is_read: req.body.is_read !== false })
    .eq("user_id", req.uid);
  if (req.body.id) {
    if (!v.idOK(req.body.id)) throw new v.HttpError(400, "Mã không hợp lệ.");
    q = q.eq("id", req.body.id);
  }
  result(await q);
  res.json({ ok: true });
});
app.delete("/api/notifications/:id", async (req, res) => {
  if (!v.idOK(req.params.id)) throw new v.HttpError(400, "Mã không hợp lệ.");
  result(
    await req.db
      .from("notifications")
      .delete()
      .eq("user_id", req.uid)
      .eq("id", req.params.id),
  );
  res.json({ ok: true });
});
const aiRequests = new Map();
async function aiAllowed(req) {
  const p = result(
    await req.db
      .from("user_preferences")
      .select("ai_enabled")
      .eq("user_id", req.uid)
      .maybeSingle(),
  );
  if (!p?.ai_enabled)
    throw new v.HttpError(
      403,
      "Bật AI trong Cài đặt để cho phép xử lý dữ liệu.",
    );
  const now = Date.now(),
    history = (aiRequests.get(req.uid) || []).filter((t) => now - t < 60000);
  if (history.length >= 4)
    throw new v.HttpError(429, "Vui lòng đợi một phút trước khi gọi AI.");
  aiRequests.set(req.uid, [...history, now]);
}
app.post("/api/ai/extract", async (req, res) => {
  await aiAllowed(req);
  const input = req.body.text;
  if (typeof input !== "string" || !input.trim() || input.length > 3000)
    throw new v.HttpError(400, "Nhập nội dung từ 1 đến 3.000 ký tự.");
  const [cs, tx] = await Promise.all([
    owned(req, "categories"),
    owned(req, "transactions"),
  ]);
  res.json(
    await extract(input, categoriesFor({ categories: cs, transactions: tx })),
  );
});
app.get("/api/ai/insights", async (req, res) => {
  await aiAllowed(req);
  const s = await getSummary(req);
  res.json({ notes: s.count ? await insights(s) : [] });
});
app.use("/api", (_, res) =>
  res.status(404).json({ error: "Không tìm thấy API." }),
);
const dist = path.join(root, "dist");
if (existsSync(dist)) {
  app.use(express.static(dist));
  app.get("/{*path}", (_, res) => res.sendFile(path.join(dist, "index.html")));
} else app.get("/", (_, res) => res.send("SmartExpense API"));
app.use((err, req, res, next) => {
  const status = err.status >= 400 && err.status <= 599 ? err.status : 500;
  if (status === 500) console.error(err.message);
  res
    .status(status)
    .json({ error: status === 500 ? "Lỗi máy chủ." : err.message });
});
const port = Number(process.env.PORT || 3001);
app.listen(port, "127.0.0.1", () =>
  console.log("SmartExpense API: http://127.0.0.1:" + port),
);
