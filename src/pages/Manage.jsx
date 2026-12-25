import { useState } from "react";
import {
  Plus,
  Edit3,
  Trash2,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  Repeat2,
  Check,
  Pause,
  Play,
} from "lucide-react";
import {
  MONEY,
  TODAY,
  dateLabel,
  shiftMonth,
  periodRange,
  shiftDay,
  summary,
} from "../../shared/finance.js";
import { Button, Card, Empty, Pill, Field, ErrorBox } from "../components/UI";
import { BudgetProgress } from "./Dashboard";
import { saveRow } from "../api";
const Actions = ({ table, row, open, remove }) => (
  <div className="row-actions">
    <button
      aria-label="Sửa"
      className="icon-btn"
      onClick={() => open(table, row)}
    >
      <Edit3 size={16} />
    </button>
    <button
      aria-label="Xóa"
      className="icon-btn danger-text"
      onClick={() => remove(table, row)}
    >
      <Trash2 size={16} />
    </button>
  </div>
);
export function Budgets({ data, open, remove }) {
  const [month, setMonth] = useState(TODAY().slice(0, 7)),
    [from, to] = periodRange("month", month + "-01"),
    s = summary(data.transactions, data.budgets, from, to);
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Ngân sách</h1>
          <p>Hạn mức chi theo danh mục</p>
        </div>
        <Button icon={Plus} onClick={() => open("budgets", { month })}>
          Thêm ngân sách
        </Button>
      </div>
      <div className="toolbar">
        <input
          aria-label="Tháng ngân sách"
          type="month"
          value={month}
          onChange={(e) => e.target.value && setMonth(e.target.value)}
        />
      </div>
      <div className="kpi-grid three">
        <div className="kpi">
          <span>Tổng hạn mức</span>
          <strong>{MONEY(s.budgetTotal)}</strong>
        </div>
        <div className="kpi">
          <span>Đã sử dụng</span>
          <strong>{MONEY(s.budgetSpent)}</strong>
        </div>
        <div className="kpi">
          <span>Còn lại</span>
          <strong>{MONEY(s.budgetTotal - s.budgetSpent)}</strong>
        </div>
      </div>
      <div className="tile-grid">
        {s.budgets.map((b) => (
          <Card
            key={b.id}
            title={b.category}
            action={
              <Actions table="budgets" row={b} open={open} remove={remove} />
            }
          >
            <div className="budget-big">{MONEY(b.amount)}</div>
            <BudgetProgress
              rows={[b]}
              threshold={data.preferences.alert_percent}
            />
            {b.forecast !== null && (
              <p className="muted">
                Dự kiến cuối tháng: <b>{MONEY(b.forecast)}</b>{" "}
                {b.forecast > Number(b.amount) && "· Có nguy cơ vượt ngân sách"}
              </p>
            )}
            {b.note && <p className="muted">{b.note}</p>}
            <Pill color={b.percent >= 100 ? "orange" : "green"}>
              {b.percent >= 100
                ? "Chạm/vượt ngân sách"
                : b.percent >= data.preferences.alert_percent
                  ? "Gần hạn mức"
                  : "Trong hạn mức"}
            </Pill>
          </Card>
        ))}
      </div>
      {!s.budgets.length && (
        <Card>
          <Empty text="Chưa có ngân sách tháng này">
            <Button icon={Plus} onClick={() => open("budgets", { month })}>
              Tạo ngân sách
            </Button>
          </Empty>
        </Card>
      )}
    </>
  );
}
export function Recurring({ data, open, remove, reload, notify }) {
  const [busy, setBusy] = useState("");
  const labels = {
    daily: "Hằng ngày",
    weekly: "Hằng tuần",
    monthly: "Hằng tháng",
  };
  async function toggle(r) {
    setBusy(r.id);
    try {
      await saveRow("recurring_rules", { ...r, active: !r.active });
      await reload();
      notify("Đã cập nhật lịch định kỳ.");
    } catch (e) {
      notify(e.message, "error");
    } finally {
      setBusy("");
    }
  }
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Định kỳ</h1>
          <p>
            {data.recurring_rules.filter((r) => r.active).length} lịch đang hoạt
            động
          </p>
        </div>
        <Button icon={Plus} onClick={() => open("recurring_rules")}>
          Thêm lịch
        </Button>
      </div>
      <div className="tile-grid">
        {data.recurring_rules.map((r) => (
          <Card
            key={r.id}
            title={r.title}
            action={
              <Actions
                table="recurring_rules"
                row={r}
                open={open}
                remove={remove}
              />
            }
          >
            <div className="recurring-icon">
              <Repeat2 size={23} />
              <Pill color={r.active ? "green" : ""}>
                {r.active ? "Đang chạy" : "Tạm dừng"}
              </Pill>
            </div>
            <strong className="budget-big">{MONEY(r.amount)}</strong>
            <div className="detail-lines">
              <span>
                Chu kỳ <b>{labels[r.frequency]}</b>
              </span>
              <span>
                Danh mục <b>{r.category}</b>
              </span>
              <span>
                Bắt đầu <b>{dateLabel(r.start_date)}</b>
              </span>
              <span>
                Kỳ tiếp theo <b>{r.active ? dateLabel(r.next_run) : "—"}</b>
              </span>
              <span>
                Đã tạo{" "}
                <b>
                  {
                    data.transactions.filter((t) =>
                      t.occurrence_key?.startsWith("recurring:" + r.id + ":"),
                    ).length
                  }{" "}
                  giao dịch
                </b>
              </span>
              <span>
                Kết thúc <b>{dateLabel(r.end_date)}</b>
              </span>
            </div>
            <Button
              variant="secondary"
              disabled={busy === r.id}
              icon={r.active ? Pause : Play}
              onClick={() => toggle(r)}
            >
              {r.active ? "Tạm dừng" : "Tiếp tục"}
            </Button>
          </Card>
        ))}
      </div>
      {!data.recurring_rules.length && (
        <Card>
          <Empty text="Chưa có giao dịch định kỳ" />
        </Card>
      )}
    </>
  );
}
export function Calendar({ data, open, remove, reload, notify }) {
  const [month, setMonth] = useState(TODAY().slice(0, 7)),
    [selected, setSelected] = useState(TODAY());
  const [from, to] = periodRange("month", month + "-01"),
    offset = (new Date(from + "T00:00:00Z").getUTCDay() + 6) % 7;
  const days = Array.from(
    { length: Math.ceil((offset + Number(to.slice(8))) / 7) * 7 },
    (_, i) => shiftDay(from, i - offset),
  );
  const tx = data.transactions.filter((t) => t.transaction_date === selected),
    rem = data.reminders.filter((r) => r.due_date === selected),
    scheduled = data.recurring_rules.filter(
      (r) => r.active && r.next_run === selected,
    );
  const change = (n) => {
    const m = shiftMonth(month, n);
    setMonth(m);
    setSelected(m + "-01");
  };
  async function done(r) {
    try {
      await saveRow("reminders", { ...r, done: !r.done });
      await reload();
      notify("Đã cập nhật nhắc nhở.");
    } catch (e) {
      notify(e.message, "error");
    }
  }
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Lịch tài chính</h1>
          <p>Giao dịch và nhắc nhở theo ngày</p>
        </div>
        <Button icon={Plus} onClick={() => open("reminders", null, selected)}>
          Thêm nhắc nhở
        </Button>
      </div>
      <div className="calendar-layout">
        <Card>
          <div className="calendar-head">
            <button
              className="icon-btn"
              aria-label="Tháng trước"
              onClick={() => change(-1)}
            >
              <ChevronLeft />
            </button>
            <h2>
              Tháng {Number(month.slice(5))}, {month.slice(0, 4)}
            </h2>
            <button
              className="icon-btn"
              aria-label="Tháng sau"
              onClick={() => change(1)}
            >
              <ChevronRight />
            </button>
            <Button
              variant="secondary"
              onClick={() => {
                setMonth(TODAY().slice(0, 7));
                setSelected(TODAY());
              }}
            >
              Hôm nay
            </Button>
          </div>
          <div className="calendar-grid">
            {["T2", "T3", "T4", "T5", "T6", "T7", "CN"].map((d) => (
              <div className="weekday" key={d}>
                {d}
              </div>
            ))}
            {days.map((d) => {
              const ts = data.transactions.filter(
                  (t) => t.transaction_date === d,
                ),
                rs = data.reminders.filter((r) => r.due_date === d && !r.done),
                inc = ts
                  .filter((t) => t.type === "income")
                  .reduce((s, t) => s + Number(t.amount), 0),
                exp = ts
                  .filter((t) => t.type === "expense")
                  .reduce((s, t) => s + Number(t.amount), 0);
              return (
                <button
                  key={d}
                  className={
                    "day " +
                    (d.startsWith(month) ? "" : "other ") +
                    (selected === d ? "active " : "") +
                    (d === TODAY() ? "today" : "")
                  }
                  onClick={() => {
                    setSelected(d);
                    if (!d.startsWith(month)) setMonth(d.slice(0, 7));
                  }}
                >
                  <b>{Number(d.slice(8))}</b>
                  {inc > 0 && (
                    <small className="green-text">+{MONEY(inc)}</small>
                  )}
                  {exp > 0 && (
                    <small className="orange-text">−{MONEY(exp)}</small>
                  )}
                  {data.recurring_rules.some(
                    (r) => r.active && r.next_run === d,
                  ) && (
                    <span
                      className="scheduled-dot"
                      title="Giao dịch định kỳ sắp đến"
                    />
                  )}
                  {rs.length > 0 && (
                    <span className="day-dot" title={rs.length + " nhắc nhở"} />
                  )}
                </button>
              );
            })}
          </div>
        </Card>
        <Card title={dateLabel(selected)} action={<CalendarDays size={20} />}>
          <div className="toolbar">
            <Button
              variant="secondary"
              icon={Plus}
              onClick={() => open("transactions", null, selected)}
            >
              Giao dịch
            </Button>
            <Button
              variant="secondary"
              icon={Plus}
              onClick={() => open("reminders", null, selected)}
            >
              Nhắc nhở
            </Button>
          </div>
          <h3>Giao dịch</h3>
          {tx.length ? (
            tx.map((t) => (
              <div className="day-item" key={t.id}>
                <div className="grow">
                  <b>{t.title}</b>
                  <small>
                    {MONEY(t.amount)} · {t.category}
                  </small>
                </div>
                <Actions
                  table="transactions"
                  row={t}
                  open={open}
                  remove={remove}
                />
              </div>
            ))
          ) : (
            <Empty text="Không có giao dịch" />
          )}
          {scheduled.length > 0 && (
            <>
              <h3>Định kỳ sắp đến</h3>
              {scheduled.map((r) => (
                <div className="day-item" key={r.id}>
                  <Repeat2 size={18} />
                  <div className="grow">
                    <b>{r.title}</b>
                    <small>{MONEY(r.amount)}</small>
                  </div>
                  <Pill>Chưa tạo</Pill>
                </div>
              ))}
            </>
          )}
          <h3>Nhắc nhở</h3>
          {rem.length ? (
            rem.map((r) => (
              <div className="day-item" key={r.id}>
                <button
                  className={"icon-btn " + (r.done ? "green-text" : "")}
                  aria-label={r.done ? "Đánh dấu chưa xong" : "Hoàn thành"}
                  onClick={() => done(r)}
                >
                  <Check size={18} />
                </button>
                <div className="grow">
                  <b className={r.done ? "strike" : ""}>{r.title}</b>
                  <small>{r.note}</small>
                </div>
                <Actions
                  table="reminders"
                  row={r}
                  open={open}
                  remove={remove}
                />
              </div>
            ))
          ) : (
            <Empty text="Không có nhắc nhở" />
          )}
        </Card>
      </div>
    </>
  );
}
