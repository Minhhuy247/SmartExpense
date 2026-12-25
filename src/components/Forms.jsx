import { useState } from "react";
import { categoriesFor, TODAY } from "../../shared/finance.js";
import { Button, Field, ErrorBox } from "./UI";
const types = [
  ["expense", "Chi tiêu"],
  ["income", "Thu nhập"],
];
export function RowForm({ table, row, data, onSave, onCancel, date }) {
  const initial = {
    transactions: {
      title: "",
      type: "expense",
      category: "Ăn uống",
      amount: "",
      transaction_date: date || TODAY(),
      note: "",
    },
    budgets: {
      category: "Ăn uống",
      amount: "",
      month: TODAY().slice(0, 7),
      note: "",
    },
    recurring_rules: {
      title: "",
      type: "expense",
      category: "Ăn uống",
      amount: "",
      frequency: "monthly",
      start_date: TODAY(),
      end_date: "",
      active: true,
    },
    reminders: { title: "", due_date: date || TODAY(), note: "", done: false },
    categories: { name: "", type: "expense", color: "#66794b" },
  }[table];
  const [f, setF] = useState({
      ...initial,
      ...row,
      ...(table === "budgets" && row?.month
        ? { month: row.month.slice(0, 7) }
        : {}),
    }),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const set = (k, v) => setF((x) => ({ ...x, [k]: v })),
    input = (k, opts = {}) => (
      <input
        {...opts}
        value={f[k] ?? ""}
        onChange={(e) => set(k, e.target.value)}
      />
    );
  const cats = categoriesFor(data, table === "budgets" ? "expense" : f.type);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await onSave(f);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="form">
      {["transactions", "recurring_rules", "categories"].includes(table) && (
        <div className="segmented">
          {types.map(([t, label]) => (
            <button
              key={t}
              type="button"
              className={f.type === t ? "selected" : ""}
              onClick={() =>
                setF((x) => ({
                  ...x,
                  type: t,
                  category: categoriesFor(data, t)[0]?.name || "",
                }))
              }
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {table === "categories" ? (
        <>
          <Field label="Tên danh mục">
            {input("name", { required: true, maxLength: 80 })}
          </Field>
          <Field label="Màu sắc">{input("color", { type: "color" })}</Field>
        </>
      ) : (
        <>
          {table !== "budgets" && (
            <Field
              label={table === "reminders" ? "Tên nhắc nhở" : "Tên giao dịch"}
            >
              {input("title", {
                required: true,
                maxLength: 160,
                placeholder: "Ví dụ: Tiền ăn trưa",
              })}
            </Field>
          )}
          {table !== "reminders" && (
            <div className="form-grid">
              <Field label="Số tiền (₫)">
                {input("amount", {
                  type: "number",
                  min: 1,
                  max: 999999999999,
                  step: 1,
                  required: true,
                })}
              </Field>
              <Field label="Danh mục">
                <select
                  value={f.category}
                  onChange={(e) => set("category", e.target.value)}
                  required
                >
                  {cats.map((c) => (
                    <option key={c.name}>{c.name}</option>
                  ))}
                </select>
              </Field>
            </div>
          )}
          {table === "transactions" && (
            <Field label="Ngày giao dịch">
              {input("transaction_date", { type: "date", required: true })}
            </Field>
          )}
          {table === "budgets" && (
            <Field label="Tháng">
              {input("month", { type: "month", required: true })}
            </Field>
          )}
          {table === "reminders" && (
            <Field label="Ngày đến hạn">
              {input("due_date", { type: "date", required: true })}
            </Field>
          )}
          {table === "recurring_rules" ? (
            <>
              <Field label="Chu kỳ">
                <select
                  value={f.frequency}
                  onChange={(e) => set("frequency", e.target.value)}
                >
                  <option value="daily">Hằng ngày</option>
                  <option value="weekly">Hằng tuần</option>
                  <option value="monthly">Hằng tháng</option>
                </select>
              </Field>
              <div className="form-grid">
                <Field label="Bắt đầu">
                  {input("start_date", { type: "date", required: true })}
                </Field>
                <Field label="Kết thúc (tuỳ chọn)">
                  {input("end_date", { type: "date", min: f.start_date })}
                </Field>
              </div>
              <label className="check">
                <input
                  type="checkbox"
                  checked={f.active}
                  onChange={(e) => set("active", e.target.checked)}
                />{" "}
                Hoạt động
              </label>
            </>
          ) : (
            <Field label="Ghi chú">
              <textarea
                rows={3}
                maxLength={500}
                value={f.note || ""}
                onChange={(e) => set("note", e.target.value)}
              />
            </Field>
          )}
          {table === "reminders" && (
            <label className="check">
              <input
                type="checkbox"
                checked={f.done}
                onChange={(e) => set("done", e.target.checked)}
              />{" "}
              Đã hoàn thành
            </label>
          )}
        </>
      )}
      <ErrorBox text={error} />
      <div className="form-actions">
        <Button type="button" variant="secondary" onClick={onCancel}>
          Hủy
        </Button>
        <Button disabled={busy}>{busy ? "Đang lưu…" : "Lưu"}</Button>
      </div>
    </form>
  );
}
