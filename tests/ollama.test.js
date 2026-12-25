import test from "node:test";
import assert from "node:assert/strict";
import { aiReady, extract, insights } from "../server/ai.js";
import { TODAY } from "../shared/finance.js";

const categories = [
  { name: "Ăn uống", type: "expense" },
  { name: "Đi lại", type: "expense" },
  { name: "Khác", type: "expense" },
  { name: "Thu khác", type: "income" },
];
const reply = (data) => Response.json({ done: true, done_reason: "stop", message: { content: JSON.stringify(data) } });

test("Ollama: kiểm tra mô hình thật qua hợp đồng API giả lập", async (t) => {
  t.mock.method(globalThis, "fetch", async (url) => {
    assert.equal(url, "http://127.0.0.1:11434/api/tags");
    return Response.json({ models: [{ name: "qwen3:4b" }] });
  });
  assert.equal(await aiReady(), true);
});

test("Ollama: trích xuất hai giao dịch, JSON schema, tắt thinking và không ghi DB", async (t) => {
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "http://127.0.0.1:11434/api/chat");
    assert.equal(options.method, "POST");
    const body = JSON.parse(options.body);
    assert.equal(body.model, "qwen3:4b");
    assert.equal(body.think, false);
    assert.equal(body.stream, false);
    assert.equal(body.format.type, "object");
    assert.deepEqual(body.format.properties.items.items.properties.amount_id.enum, [1, 2]);
    return reply({
      items: [
        { amount_id: 1, kind: "record", title: "Ăn sáng", type: "expense", category_id: 1, date_id: 0, note: "", reason: "" },
        { amount_id: 2, kind: "record", title: "Đổ xăng", type: "expense", category_id: 2, date_id: 0, note: "", reason: "" },
        { amount_id: 99, kind: "record", title: "Không hợp lệ", type: "expense", category_id: 3, date_id: 1 },
      ],
      warnings: [],
    });
  });
  const result = await extract("Hôm nay chi 30 nghìn cho bữa sáng, rồi mua xăng 50 nghìn", categories);
  assert.equal(result.items.length, 2);
  assert.equal(result.items.reduce((a,x) => a+x.amount, 0), 80000);
  assert.equal(result.warnings.length, 1);
  assert.equal(result.items[0].automation_processed_at, undefined);
});

test("Ollama: từ chối dữ liệu hỏng, giải phóng bộ xử lý sau lỗi", async (t) => {
  const f = t.mock.method(globalThis, "fetch", async () => Response.json({ done: true, message: { content: "not json" } }));
  await assert.rejects(extract("30 nghìn cho một món chưa rõ", categories), { status: 502 });
  f.mock.mockImplementation(async () => reply({ items: [{ amount_id: 1, kind: "unclear", reason: "Chưa đủ dữ liệu" }] }));
  assert.equal((await extract("30 nghìn cho một món chưa rõ", categories)).warnings.length, 1);
});

test("Ollama: nhận xét báo cáo chỉ dựa số liệu tổng hợp", async (t) => {
  t.mock.method(globalThis, "fetch", async (_, options) => {
    const body = JSON.parse(options.body);
    assert.equal(body.format.properties.notes.type, "array");
    assert.equal(body.messages[1].content.includes("test@example.invalid"), false);
    return reply({ notes: ["Chi tiêu thấp hơn thu nhập."] });
  });
  const notes = await insights({ income: 100000, expense: 50000, balance: 50000, count: 1, email: "test@example.invalid" });
  assert.deepEqual(notes, ["Chi tiêu thấp hơn thu nhập."]);
});
