// Hàm dùng chung: ngày theo múi giờ Việt Nam, tiền VND, không gọi mạng.
export const TODAY = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
export const MONEY = (n) =>
  new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(Number(n) || 0);
export const shortMoney = (n) =>
  new Intl.NumberFormat("vi-VN", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(n);
export const dateLabel = (d) =>
  d ? d.slice(0, 10).split("-").reverse().join("/") : "—";
export const shiftDay = (d, n) => {
  const x = new Date(d + "T00:00:00Z");
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};
export const shiftMonth = (m, n) => {
  const x = new Date(m.slice(0, 7) + "-01T00:00:00Z");
  x.setUTCMonth(x.getUTCMonth() + n);
  return x.toISOString().slice(0, 7);
};
export const dateOK = (d) =>
  typeof d === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(d) &&
  !Number.isNaN(Date.parse(d)) &&
  new Date(d).toISOString().slice(0, 10) === d &&
  d >= "1900-01-01" &&
  d <= "2100-12-31";
export const DEFAULT_CATEGORIES = [
  ["Ăn uống", "expense", "#CA8558"],
  ["Đi lại", "expense", "#81946E"],
  ["Mua sắm", "expense", "#BCA175"],
  ["Hóa đơn", "expense", "#597D86"],
  ["Nhà ở", "expense", "#857354"],
  ["Giải trí", "expense", "#AA756C"],
  ["Sức khỏe", "expense", "#658E88"],
  ["Giáo dục", "expense", "#9B9262"],
  ["Khác", "expense", "#A8A6A1"],
  ["Lương", "income", "#58794B"],
  ["Thưởng", "income", "#90A675"],
  ["Thu khác", "income", "#789A91"],
].map(([name, type, color]) => ({ name, type, color, default: true }));
export const categoriesFor = (data, type) => {
  const map = new Map(
    DEFAULT_CATEGORIES.filter((c) => !type || c.type === type).map((c) => [
      c.type + "|" + c.name,
      c,
    ]),
  );
  for (const c of data.categories || [])
    if (!type || c.type === type) map.set(c.type + "|" + c.name, c);
  for (const t of data.transactions || [])
    if (!type || t.type === type)
      if (!map.has(t.type + "|" + t.category))
        map.set(t.type + "|" + t.category, {
          name: t.category,
          type: t.type,
          color: "#8C9581",
        });
  return [...map.values()];
};
export function periodRange(kind, anchor = TODAY()) {
  const m = anchor.slice(0, 7),
    y = anchor.slice(0, 4);
  if (kind === "day") return [anchor, anchor];
  if (kind === "year") return [y + "-01-01", y + "-12-31"];
  if (kind === "quarter") {
    const start =
      y +
      "-" +
      String(Math.floor((Number(m.slice(5)) - 1) / 3) * 3 + 1).padStart(2, "0");
    return [start + "-01", shiftDay(shiftMonth(start, 3) + "-01", -1)];
  }
  return [m + "-01", shiftDay(shiftMonth(m, 1) + "-01", -1)];
}
export function summary(txs, budgets, from, to) {
  const rows = txs.filter(
    (t) => t.transaction_date >= from && t.transaction_date <= to,
  );
  const total = (list, type) =>
    list
      .filter((t) => t.type === type)
      .reduce((s, t) => s + Number(t.amount), 0);
  const income = total(rows, "income"),
    expense = total(rows, "expense");
  const duration =
    Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1;
  const months =
    (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 +
    Number(to.slice(5, 7)) -
    Number(from.slice(5, 7)) +
    1;
  const wholeMonths =
    from.endsWith("-01") && to === periodRange("month", to)[1];
  const prevFrom = wholeMonths
      ? shiftMonth(from, -months) + "-01"
      : shiftDay(from, -duration),
    prevTo = shiftDay(from, -1),
    prev = txs.filter(
      (t) => t.transaction_date >= prevFrom && t.transaction_date <= prevTo,
    );
  const groups = new Map(),
    timeline = new Map();
  const monthly = duration > 92;
  for (const t of rows) {
    if (t.type === "expense")
      groups.set(t.category, (groups.get(t.category) || 0) + Number(t.amount));
    const k = monthly ? t.transaction_date.slice(0, 7) : t.transaction_date;
    const v = timeline.get(k) || { date: k, income: 0, expense: 0 };
    v[t.type] += Number(t.amount);
    timeline.set(k, v);
  }
  for (
    let d = from;
    d <= to;
    d = monthly ? shiftMonth(d, 1) + "-01" : shiftDay(d, 1)
  ) {
    const k = monthly ? d.slice(0, 7) : d;
    if (!timeline.has(k)) timeline.set(k, { date: k, income: 0, expense: 0 });
  }
  const month = from.slice(0, 7),
    budgetRows = budgets
      .filter((b) => b.month.slice(0, 7) === month)
      .map((b) => {
        const spent = txs
          .filter(
            (t) =>
              t.type === "expense" &&
              t.category === b.category &&
              t.transaction_date.startsWith(month),
          )
          .reduce((s, t) => s + Number(t.amount), 0);
        return { ...b, spent, percent: (spent / Number(b.amount)) * 100 };
      });
  const today = TODAY(),
    elapsed = Number(today.slice(8)),
    current = today.slice(0, 7) === month;
  const monthRows = txs.filter(
    (t) =>
      t.type === "expense" &&
      t.transaction_date.startsWith(month) &&
      t.transaction_date <= today,
  );
  const distinctDays = new Set(monthRows.map((t) => t.transaction_date)).size;
  const monthLength = Number(periodRange("month", from)[1].slice(8));
  const forecast =
    current && elapsed >= 7 && distinctDays >= 3
      ? Math.round((total(monthRows, "expense") / elapsed) * monthLength)
      : null;
  for (const b of budgetRows) {
    const categoryRows = monthRows.filter((t) => t.category === b.category);
    b.forecast =
      current &&
      elapsed >= 7 &&
      new Set(categoryRows.map((t) => t.transaction_date)).size >= 3
        ? Math.round((total(categoryRows, "expense") / elapsed) * monthLength)
        : null;
  }
  return {
    income,
    expense,
    balance: income - expense,
    count: rows.length,
    categories: [...groups]
      .map(([category, amount]) => ({ category, amount }))
      .sort((a, b) => b.amount - a.amount),
    timeline: [...timeline.values()].sort((a, b) =>
      a.date.localeCompare(b.date),
    ),
    previous: {
      income: total(prev, "income"),
      expense: total(prev, "expense"),
      from: prevFrom,
      to: prevTo,
    },
    budgets: budgetRows,
    budgetTotal: budgetRows.reduce((s, b) => s + Number(b.amount), 0),
    budgetSpent: budgetRows.reduce((s, b) => s + b.spent, 0),
    forecast,
  };
}
export const transactionKey = (t) =>
  [
    String(t.title).trim().toLocaleLowerCase("vi"),
    t.type,
    t.category,
    Number(t.amount),
    t.transaction_date,
  ].join("|");
