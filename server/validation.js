import { dateOK, TODAY } from "../shared/finance.js";
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
export const fail = (message) => {
  throw new HttpError(400, message);
};
const chu = (x, max, field, required = true) => {
  if (typeof x !== "string" || (required && !x.trim()) || x.trim().length > max)
    fail(field + " không hợp lệ.");
  return x.trim();
};
const tien = (x) => {
  const n = Number(x);
  if (!Number.isSafeInteger(n) || n <= 0 || n > 999999999999)
    fail("Số tiền phải là số nguyên dương, tối đa 999.999.999.999 ₫.");
  return n;
};
const ngay = (x) => {
  if (!dateOK(x)) fail("Ngày không hợp lệ.");
  return x;
};
const loai = (x) => {
  if (!["income", "expense"].includes(x)) fail("Loại giao dịch không hợp lệ.");
  return x;
};
const bool = (x, def = true) => (typeof x === "boolean" ? x : def);
export const idOK = (x) =>
  typeof x === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
export function transaction(x) {
  return {
    title: chu(x.title, 160, "Tên giao dịch"),
    category: chu(x.category, 80, "Danh mục"),
    type: loai(x.type),
    amount: tien(x.amount),
    transaction_date: ngay(x.transaction_date),
    note: chu(x.note ?? "", 500, "Ghi chú", false),
    automation_processed_at: null,
  };
}
export function budget(x) {
  return {
    category: chu(x.category, 80, "Danh mục"),
    amount: tien(x.amount),
    month:
      ngay(String(x.month).length === 7 ? x.month + "-01" : x.month).slice(
        0,
        7,
      ) + "-01",
    note: chu(x.note ?? "", 500, "Ghi chú", false),
  };
}
export function recurring(x, old) {
  const start = ngay(x.start_date),
    end = x.end_date ? ngay(x.end_date) : null;
  if (end && end < start) fail("Ngày kết thúc phải từ ngày bắt đầu.");
  if (!["daily", "weekly", "monthly"].includes(x.frequency))
    fail("Chu kỳ không hợp lệ.");
  if (!old && start < TODAY()) fail("Ngày bắt đầu không được trước hôm nay.");
  let next = old?.next_run || start;
  if (old && (old.start_date !== start || old.frequency !== x.frequency)) {
    if (start < TODAY()) fail("Khi đổi lịch, chọn ngày bắt đầu từ hôm nay.");
    next = start;
  }
  return {
    title: chu(x.title, 160, "Tên giao dịch"),
    category: chu(x.category, 80, "Danh mục"),
    type: loai(x.type),
    amount: tien(x.amount),
    frequency: x.frequency,
    start_date: start,
    end_date: end,
    next_run: next,
    day_of_month: Math.min(28, Number(start.slice(8))),
    active: bool(x.active),
  };
}
export function reminder(x, old) {
  const due = ngay(x.due_date);
  return {
    title: chu(x.title, 160, "Tên nhắc nhở"),
    due_date: due,
    note: chu(x.note ?? "", 500, "Ghi chú", false),
    done: bool(x.done, false),
    ...(old?.due_date === due ? {} : { notified_at: null }),
  };
}
export function category(x) {
  if (!/^#[0-9a-f]{6}$/i.test(x.color)) fail("Màu không hợp lệ.");
  return {
    name: chu(x.name, 80, "Tên danh mục"),
    type: loai(x.type),
    color: x.color,
  };
}
export function preferences(x) {
  const p = Number(x.alert_percent);
  if (!Number.isInteger(p) || p < 1 || p > 99)
    fail("Ngưỡng cảnh báo từ 1 đến 99%.");
  return {
    alert_near: bool(x.alert_near),
    alert_exceeded: bool(x.alert_exceeded),
    alert_percent: p,
    monthly_summary: bool(x.monthly_summary),
    anomaly_alert: bool(x.anomaly_alert),
    reminder_alert: bool(x.reminder_alert),
    ai_enabled: bool(x.ai_enabled, false),
  };
}
export function profile(x) {
  return { full_name: chu(x.full_name, 100, "Họ tên") };
}
