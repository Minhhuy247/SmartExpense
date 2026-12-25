import test from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { csvParse, readImport } from "../src/export.js";
const header = [
  "Tên giao dịch",
  "Loại",
  "Danh mục",
  "Số tiền",
  "Ngày",
  "Ghi chú",
];
test("CSV: tiêu đề, dấu phẩy, dấu ngoặc kép, Unicode và ngày", async () => {
  const rows = csvParse('a,b\r\n"c,d","e""f"\r\n');
  assert.deepEqual(rows, [
    ["a", "b"],
    ["c,d", 'e"f'],
  ]);
  const file = {
    name: "test.csv",
    size: 100,
    text: async () =>
      header.join(",") +
      '\n"Ăn, uống",Chi tiêu,Ăn uống,45000,2026-12-25,"ghi chú"',
  };
  const [row] = await readImport(file);
  assert.equal(row.title, "Ăn, uống");
  assert.equal(row.amount, 45000);
  assert.equal(row.type, "expense");
  assert.equal(row.transaction_date, "2026-12-25");
  await assert.rejects(() =>
    readImport({ ...file, text: async () => "bad,header" }),
  );
});
test("Excel XLSX: đọc ngày thực và số tiền", async () => {
  const book = new ExcelJS.Workbook(),
    sheet = book.addWorksheet("Giao dịch");
  sheet.addRow(header);
  sheet.addRow([
    "Lương",
    "Thu nhập",
    "Lương",
    2000000,
    new Date("2026-12-25T00:00:00Z"),
    "",
  ]);
  const bytes = await book.xlsx.writeBuffer();
  const [r] = await readImport({
    name: "test.xlsx",
    size: bytes.byteLength,
    arrayBuffer: async () => bytes,
  });
  assert.equal(r.transaction_date, "2026-12-25");
  assert.equal(r.amount, 2000000);
  assert.equal(r.type, "income");
});
