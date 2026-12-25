import test from "node:test";
import assert from "node:assert/strict";
import {
  summary,
  periodRange,
  dateOK,
  transactionKey,
  categoriesFor,
} from "../shared/finance.js";
import {
  transaction,
  budget,
  recurring,
  preferences,
} from "../server/validation.js";
test("Ngày, tháng nhuận và quý", () => {
  assert.equal(dateOK("2024-02-29"), true);
  assert.equal(dateOK("2025-02-29"), false);
  assert.deepEqual(periodRange("quarter", "2026-12-25"), [
    "2026-10-01",
    "2026-12-31",
  ]);
  assert.deepEqual(periodRange("month", "2024-02-12"), [
    "2024-02-01",
    "2024-02-29",
  ]);
});
test("Tính tổng, kỳ trước, ngân sách và danh mục", () => {
  const t = [
    { transaction_date: "2026-11-01", type: "income", amount: 1000000 },
    {
      transaction_date: "2026-11-02",
      type: "expense",
      category: "Ăn uống",
      amount: 300000,
    },
    {
      transaction_date: "2026-10-20",
      type: "expense",
      category: "Ăn uống",
      amount: 100000,
    },
  ];
  const s = summary(
    t,
    [{ month: "2026-11-01", category: "Ăn uống", amount: 400000 }],
    "2026-11-01",
    "2026-11-30",
  );
  assert.equal(s.balance, 700000);
  assert.equal(s.expense, 300000);
  assert.equal(s.previous.expense, 100000);
  assert.equal(s.budgets[0].percent, 75);
  assert.equal(s.timeline.length, 30);
});
test("Kiểm tra số tiền và loại giao dịch", () => {
  const base = {
    title: "Bữa trưa",
    type: "expense",
    category: "Ăn uống",
    transaction_date: "2026-12-01",
    amount: 50000,
  };
  assert.equal(transaction(base).amount, 50000);
  assert.throws(() => transaction({ ...base, amount: -2 }));
  assert.throws(() => transaction({ ...base, amount: 0.2 }));
  assert.throws(() => transaction({ ...base, type: "abc" }));
  assert.throws(() => transaction({ ...base, transaction_date: "2026-02-30" }));
  assert.equal(
    budget({ category: "Ăn uống", amount: 100, month: "2026-12" }).month,
    "2026-12-01",
  );
  assert.throws(() => preferences({ alert_percent: 100 }));
  assert.equal(
    transactionKey(base),
    transactionKey({ ...base, title: " BỮA TRƯA " }),
  );
  assert.ok(categoriesFor({}, "income").some((c) => c.name === "Lương"));
});
