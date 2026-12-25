// Kiểm thử UI độc lập: dữ liệu fixture chỉ tồn tại trong trình duyệt kiểm thử.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { summary, TODAY } from "../shared/finance.js";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
await page.addInitScript(() => {
  window.__sounds = 0;
  const Ctx = window.AudioContext;
  window.AudioContext = class extends Ctx {
    createOscillator() {
      const osc = super.createOscillator();
      const start = osc.start.bind(osc);
      osc.start = (...args) => { window.__sounds++; return start(...args); };
      return osc;
    }
  };
});

page.on("pageerror", (e) => errors.push(e.message));
const user = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "test@example.invalid",
  aud: "authenticated",
  role: "authenticated",
  user_metadata: { full_name: "Test UI" },
  app_metadata: {},
  created_at: new Date().toISOString(),
};
const jwt =
  [
    { alg: "HS256", typ: "JWT" },
    {
      sub: user.id,
      exp: Math.floor(Date.now() / 1000) + 3600,
      role: "authenticated",
      aud: "authenticated",
    },
  ]
    .map((x) => Buffer.from(JSON.stringify(x)).toString("base64url"))
    .join(".") + ".test";
const date = TODAY(),
  month = date.slice(0, 7) + "-01";
const data = {
  profile: { full_name: "Test UI" },
  preferences: {
    alert_near: true,
    alert_exceeded: true,
    alert_percent: 80,
    monthly_summary: true,
    anomaly_alert: true,
    reminder_alert: true,
    ai_enabled: true,
  },
  transactions: [
    {
      id: "a",
      title: "Tiền ăn",
      category: "Ăn uống",
      type: "expense",
      amount: 120000,
      transaction_date: date,
      note: "",
      created_at: date,
    },
    {
      id: "b",
      title: "Lương",
      category: "Lương",
      type: "income",
      amount: 5000000,
      transaction_date: date,
      note: "",
      created_at: date,
    },
  ],
  budgets: [{ id: "c", category: "Ăn uống", amount: 500000, month }],
  categories: [],
  recurring_rules: [],
  reminders: [],
  notifications: [],
  monthly_reports: [],
  automation_logs: [],
};
await page.route("https://test.supabase.co/**", async (route) => {
  const url = route.request().url(),
    body = url.includes("/token")
      ? {
          access_token: jwt,
          refresh_token: "test-refresh",
          expires_in: 3600,
          token_type: "bearer",
          user,
        }
      : user;
  await route.fulfill({
    json: body,
    headers: { "access-control-allow-origin": "*" },
  });
});
await page.route("**/api/**", async (route) => {
  const u = new URL(route.request().url()),
    p = u.pathname,
    method = route.request().method(),
    body = route.request().postDataJSON?.() || {};
  let r = { ok: true };
  if (p === "/api/config")
    r = {
      configured: true,
      url: "https://test.supabase.co",
      key: "sb_publishable_test",
      aiAvailable: true,
    };
  else if (p === "/api/data") r = data;
  else if (p === "/api/summary")
    r = summary(
      data.transactions,
      data.budgets,
      u.searchParams.get("from"),
      u.searchParams.get("to"),
    );
  else if (p === "/api/rows/transactions" && method === "POST") {
    data.transactions.unshift({
      ...body,
      id: "new-" + Date.now(),
      created_at: date,
    });
    r = data.transactions[0];
    data.notifications.unshift({id:"test-notif",user_id:user.id,title:"Đã chạm hoặc vượt ngân sách",message:"Ăn uống: 123% hạn mức.",type:"warning",kind:"budget",is_read:false,created_at:new Date().toISOString()});
  } else if (p === "/api/ai/extract")
    r = {
      items: [
        {
          title: "Giao dịch AI thử",
          category: "Ăn uống",
          type: "expense",
          amount: 45000,
          transaction_date: date,
          note: "",
        },
      ],
      warnings: [],
    };
  else if (p === "/api/transactions/batch") {
    data.transactions.push(
      ...body.items.map((x, i) => ({ ...x, id: "batch-" + i })),
    );
    r = { count: body.items.length, skipped: 0 };
  }
  await route.fulfill({ json: r });
});
try {
  const base = process.env.TEST_URL || "http://127.0.0.1:3001";
  await page.goto(base);
  await page.getByRole("heading", { name: "Đăng nhập", exact: true }).waitFor();
  await page.getByLabel("Email", { exact: true }).fill(user.email);
  await page.getByLabel("Mật khẩu", { exact: true }).fill("test123456");
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await page
    .getByRole("heading", { name: "Tổng quan", exact: true })
    .waitFor({ timeout: 15000 });
  await page.getByText("Dòng tiền", { exact: true }).waitFor();
  
  for (const title of [
    "Giao dịch",
    "Ngân sách",
    "Lịch tài chính",
    "Định kỳ",
    "Báo cáo",
    "Thông báo",
    "Danh mục",
    "Cài đặt",
  ]) {
    await page
      .locator("nav")
      .getByRole("button", { name: title, exact: true })
      .click();
    await page.getByRole("heading", { name: title, exact: true }).waitFor();
  }
  await page
    .locator("nav")
    .getByRole("button", { name: "Giao dịch", exact: true })
    .click();
  await page.getByRole("button", { name: "Thêm giao dịch" }).click();
  await page.getByLabel("Tên giao dịch").fill("Giao dịch kiểm thử");
  await page.getByLabel("Số tiền (₫)").fill("12345");
  await page.getByRole("button", { name: "Lưu", exact: true }).click();
  await page.getByText("Giao dịch kiểm thử", { exact: true }).waitFor();
  await page.locator(".notification-toast").getByText(/Đã chạm hoặc vượt ngân sách/).waitFor({timeout:5000});
  await page.waitForFunction(()=>window.__sounds===2,{},{timeout:5000});
  await page.getByRole("button",{name:"Đóng thông báo mới"}).click();
  await page.getByRole("button",{name:"Tắt âm báo"}).click();
  await page.getByRole("button",{name:"Bật âm báo"}).waitFor();
  await page.getByRole("button",{name:"Bật âm báo"}).click();
  console.log("INSTANT UI PASS: toast + 2 âm + nút bật/tắt âm báo");
  await page.getByRole("button", { name: "Nhập AI" }).click();
  await page.getByLabel("Nội dung giao dịch").fill("Ăn trưa 45 nghìn");
  await page.getByRole("button", { name: "Phân tích", exact: true }).click();
  await page.getByRole("button", { name: "Xác nhận lưu giao dịch" }).click();
  await page.getByText("Giao dịch AI thử", { exact: true }).waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Mở menu" }).click();
  await page
    .locator("nav")
    .getByRole("button", { name: "Tổng quan", exact: true })
    .click();
  await page.getByRole("heading", { name: "Tổng quan", exact: true }).waitFor();
  await page.getByText("Dòng tiền", { exact: true }).waitFor();
  
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
    false,
    "Mobile overflow",
  );
  assert.deepEqual(errors, []);
  console.log(
    "UI PASS: authentication giả lập, 9 trang, thêm giao dịch, duyệt AI, mobile không tràn ngang.",
  );
} finally {
  await browser.close();
}
