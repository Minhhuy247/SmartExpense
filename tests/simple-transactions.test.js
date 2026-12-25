import test from "node:test";
import assert from "node:assert/strict";
import { extract, simpleTransactions } from "../server/ai.js";
import { DEFAULT_CATEGORIES, TODAY } from "../shared/finance.js";

test("Nhập nhiều khoản trong một câu: sửa lỗi bỏ sót đổ xăng", async (t) => {
  const fetchMock = t.mock.method(globalThis, "fetch", async () => {
    throw new Error("Câu đơn giản không cần gọi Ollama");
  });
  const r = await extract("Hôm nay ăn sáng hết 30 nghìn, đổ xăng hết 50 nghìn", DEFAULT_CATEGORIES);
  assert.deepEqual(r.items, [
    { title: "ăn sáng", amount: 30000, category: "Ăn uống", type: "expense", transaction_date: TODAY(), note: "" },
    { title: "đổ xăng", amount: 50000, category: "Đi lại", type: "expense", transaction_date: TODAY(), note: "" },
  ]);
  assert.deepEqual(r.warnings, []);
  assert.equal(fetchMock.mock.callCount(), 0);
});

test("Đọc ngày tương đối, chữ hoa, dấu tách khoản và tiền thập phân", () => {
  const r = simpleTransactions("Hôm qua: Đổ xăng 50k và ăn trưa 30.000 đ; nhận lương 1,5 triệu", DEFAULT_CATEGORIES, "2026-12-26");
  assert.deepEqual(r.items.map(x => [x.amount, x.transaction_date, x.type]), [
    [50000, "2026-12-25", "expense"],
    [30000, "2026-12-25", "expense"],
    [1500000, "2026-12-25", "income"],
  ]);
});

test("Không tự suy diễn khoản chưa rõ, số âm, tổng tiền, đơn vị hoặc ngày khác", () => {
  for (const input of [
    "không ăn sáng 30k",
    "định ăn sáng 30k",
    "ăn sáng -30k",
    "ăn sáng 0k",
    "ăn sáng 30k, đổ xăng",
    "ăn sáng 30k, tổng 30k",
    "ăn sáng 30k và hôm qua đổ xăng 50k",
    "ăn sáng 30 đô",
    "ăn sáng 5/12",
    "ăn sáng 1.000 nghìn",
    "ăn sáng 30k, khoản chưa rõ 50k",
  ]) assert.equal(simpleTransactions(input, DEFAULT_CATEGORIES, "2026-12-26"), null, input);
});

test("Không cắt mất khoản vượt giới hạn hoặc thiếu danh mục", () => {
  assert.equal(simpleTransactions(Array(21).fill("ăn sáng 30k").join(", "), DEFAULT_CATEGORIES), null);
  assert.equal(simpleTransactions("ăn sáng 30k", []), null);
});

test("Bản chép giọng nói không có dấu phẩy: ăn trưa 45.000, tiền điện 60.000", async (t) => {
  const fetchMock = t.mock.method(globalThis, "fetch", async () => {
    throw new Error("Không cần gọi Ollama với câu rõ nghĩa");
  });
  const r = await extract("Hôm nay ăn trưa 45.000 tiền điện 60.000", DEFAULT_CATEGORIES);
  assert.deepEqual(r.items.map(x => [x.title, x.amount, x.category, x.transaction_date]), [
    ["ăn trưa", 45000, "Ăn uống", TODAY()],
    ["tiền điện", 60000, "Hóa đơn", TODAY()],
  ]);
  assert.equal(r.items.reduce((sum, x) => sum + x.amount, 0), 105000);
  assert.deepEqual(r.warnings, []);
  assert.equal(fetchMock.mock.callCount(), 0);
});

test("Giọng nói: đơn vị, dấu thập phân, nhiều khoản không dấu câu", () => {
  const r = simpleTransactions("Hôm qua ăn sáng 30 nghìn đổ xăng 50k tiền điện 1,5 triệu", DEFAULT_CATEGORIES, "2026-12-26");
  assert.deepEqual(r.items.map(x => [x.amount, x.transaction_date]), [
    [30000, "2026-12-25"], [50000, "2026-12-25"], [1500000, "2026-12-25"],
  ]);
  for (const input of ["ăn trưa 45.000 tiền điện", "ăn trưa 45.000 tổng 45.000", "ăn trưa 45.000 không trả tiền điện 60.000", "ăn trưa 45.000 hôm qua tiền điện 60.000", "ăn trưa 45.000abc", "ăn trưa 45.000 60.000"]) {
    assert.equal(simpleTransactions(input, DEFAULT_CATEGORIES), null, input);
  }
});
