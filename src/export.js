import { dateOK } from "../shared/finance.js";
const headers = [
  "Tên giao dịch",
  "Loại",
  "Danh mục",
  "Số tiền",
  "Ngày",
  "Ghi chú",
];
const values = (t) => [
  t.title,
  t.type === "income" ? "Thu nhập" : "Chi tiêu",
  t.category,
  Number(t.amount),
  t.transaction_date,
  t.note || "",
];
const safeCell = (x) =>
  typeof x === "string" && /^[=+\-@\t\r]/.test(x) ? "'" + x : x;
function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function csvExport(rows) {
  const csv = [headers, ...rows.map(values)]
    .map((r) =>
      r
        .map((x) => '"' + String(safeCell(x)).replaceAll('"', '""') + '"')
        .join(","),
    )
    .join("\r\n");
  download(
    new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }),
    "SmartExpense-giao-dich.csv",
  );
}
export async function excelExport(
  rows,
  name = "SmartExpense-giao-dich",
  summary = null,
) {
  const { default: ExcelJS } = await import("exceljs");
  const book = new ExcelJS.Workbook(),
    sheet = book.addWorksheet("Giao dịch");
  sheet.addRow(headers);
  rows.forEach((t) => sheet.addRow(values(t).map(safeCell)));
  sheet.columns.forEach((c, i) => (c.width = [28, 15, 20, 20, 16, 40][i]));
  sheet.getColumn(4).numFmt = "#,##0";
  sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  sheet.getRow(1).fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF344B38" },
  };
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  sheet.autoFilter = "A1:F1";
  if (summary) {
    const s = book.addWorksheet("Tổng hợp");
    s.addRows([
      ["Thu nhập", summary.income],
      ["Chi tiêu", summary.expense],
      ["Chênh lệch", summary.balance],
      ["Số giao dịch", summary.count],
      ["Danh mục", "Chi tiêu"],
      ...summary.categories.map((c) => [c.category, c.amount]),
    ]);
    s.columns = [{ width: 27 }, { width: 21 }];
    s.getColumn(2).numFmt = "#,##0";
  }
  download(
    new Blob([await book.xlsx.writeBuffer()], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
    name + ".xlsx",
  );
}
export function csvParse(text) {
  const rows = [];
  let row = [],
    cell = "",
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = !quoted;
    } else if (c === "," && !quoted) {
      row.push(cell);
      cell = "";
    } else if ((c === "\n" || c === "\r") && !quoted) {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      if (row.some((x) => x !== "")) rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (quoted) throw new Error("CSV có dấu ngoặc kép chưa đóng.");
  row.push(cell);
  if (row.some((x) => x !== "")) rows.push(row);
  return rows;
}
export async function readImport(file) {
  if (file.size > 5 * 1024 * 1024) throw new Error("Tệp tối đa 5 MB.");
  let rows;
  if (file.name.toLowerCase().endsWith(".csv"))
    rows = csvParse((await file.text()).replace(/^\ufeff/, ""));
  else if (file.name.toLowerCase().endsWith(".xlsx")) {
    const { default: ExcelJS } = await import("exceljs"),
      book = new ExcelJS.Workbook();
    await book.xlsx.load(await file.arrayBuffer());
    rows = [];
    book.worksheets[0].eachRow((r) =>
      rows.push(
        r.values.slice(1).map((v) => {
          if (v instanceof Date) return v.toISOString().slice(0, 10);
          if (v && typeof v === "object") return v.result ?? v.text ?? "";
          return v ?? "";
        }),
      ),
    );
  } else throw new Error("Chỉ hỗ trợ CSV và XLSX.");
  if (!rows.length || headers.some((h, i) => String(rows[0][i]).trim() !== h))
    throw new Error(
      "Cột không đúng mẫu. Hãy xuất một tệp từ trang Giao dịch để lấy tiêu đề.",
    );
  if (rows.length > 501) throw new Error("Tối đa 500 dòng mỗi lần nhập.");
  return rows
    .slice(1)
    .map((r) => ({
      title: String(r[0] ?? ""),
      type: ["income", "Thu nhập"].includes(r[1])
        ? "income"
        : ["expense", "Chi tiêu"].includes(r[1])
          ? "expense"
          : "",
      category: String(r[2] ?? ""),
      amount: Number(r[3]),
      transaction_date: String(r[4] ?? ""),
      note: String(r[5] ?? ""),
    }));
}
