import { useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Wallet,
  Target,
  Sparkles,
  Plus,
  ArrowRight,
  CalendarDays,
} from "lucide-react";
import { MONEY, dateLabel, TODAY } from "../../shared/finance.js";
import { Button, Card, Empty, Loading, ErrorBox, Pill } from "../components/UI";
import { FlowChart, CategoryChart } from "../components/Charts";
import { usePeriod, Period, useSummary } from "../components/Period";
import { api } from "../api";
export function Kpis({ s }) {
  const rows = [
    {
      label: "Thu nhập",
      value: s.income,
      Icon: ArrowDownLeft,
      cls: "income",
      prev: s.previous.income,
    },
    {
      label: "Chi tiêu",
      value: s.expense,
      Icon: ArrowUpRight,
      cls: "expense",
      prev: s.previous.expense,
    },
    { label: "Chênh lệch thu chi", value: s.balance, Icon: Wallet, cls: "net" },
    {
      label: "Ngân sách tháng đầu kỳ",
      value: s.budgetTotal,
      Icon: Target,
      cls: "budget",
    },
  ];
  return (
    <div className="kpi-grid">
      {rows.map(({ label, value, Icon, cls, prev }) => (
        <div className={"kpi " + cls} key={label}>
          <div className="kpi-label">
            <span>{label}</span>
            <div className="kpi-icon">
              <Icon size={20} />
            </div>
          </div>
          <strong>{MONEY(value)}</strong>
          {prev !== undefined ? (
            <small>
              {prev > 0
                ? (value >= prev ? "+" : "") +
                  Math.round(((value - prev) / prev) * 100) +
                  "% so với kỳ liền trước"
                : "Kỳ trước: " + MONEY(prev)}
            </small>
          ) : (
            <small>
              {cls === "net"
                ? "Trong kỳ đã chọn"
                : "Đã dùng " + MONEY(s.budgetSpent)}
            </small>
          )}
        </div>
      ))}
    </div>
  );
}
export function BudgetProgress({ rows, onClick, threshold = 80 }) {
  return rows.length ? (
    <div className="budget-list">
      {rows.map((b) => (
        <div className="budget-progress" key={b.id}>
          <div>
            <strong>{b.category}</strong>
            <span>
              {MONEY(b.spent)} / {MONEY(b.amount)}
            </span>
          </div>
          <div className="progress">
            <div
              className={
                b.percent >= 100 ? "over" : b.percent >= threshold ? "near" : ""
              }
              style={{ width: Math.min(100, b.percent) + "%" }}
            />
          </div>
          <small>
            {Math.round(b.percent)}% đã sử dụng{" "}
            {b.percent >= 100 && " · Đã chạm/vượt hạn mức"}
          </small>
        </div>
      ))}
    </div>
  ) : (
    <Empty text="Chưa thiết lập ngân sách">
      {onClick && (
        <Button variant="secondary" onClick={onClick}>
          Tạo ngân sách
        </Button>
      )}
    </Empty>
  );
}
export function InsightCard({ period, s, enabled, available, navigate }) {
  const [notes, setNotes] = useState([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const run = async () => {
    setBusy(true);
    setError("");
    setNotes([]);
    try {
      setNotes(
        (await api("/ai/insights?from=" + period.from + "&to=" + period.to))
          .notes,
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card
      title="Phân tích chi tiêu"
      className="insight-card"
      action={<Sparkles size={20} />}
    >
      <div className="insight-number">
        <small>Dự kiến chi tháng hiện tại</small>
        <strong>
          {s.forecast === null ? "Chưa đủ dữ liệu" : MONEY(s.forecast)}
        </strong>
        {s.forecast !== null && (
          <small>
            Ước tính theo tốc độ chi đến hiện tại, không phải số liệu thực tế.
          </small>
        )}
      </div>
      {s.categories[0] && (
        <p>
          Danh mục chi nhiều nhất: <b>{s.categories[0].category}</b> ·{" "}
          {MONEY(s.categories[0].amount)}
        </p>
      )}
      {notes.map((n, i) => (
        <p className="ai-note" key={i}>
          {n}
        </p>
      ))}
      <ErrorBox text={error} />
      {available && enabled ? (
        <Button
          variant="secondary"
          icon={Sparkles}
          disabled={busy || !s.count}
          onClick={run}
        >
          {busy ? "Đang phân tích…" : "Nhận xét AI"}
        </Button>
      ) : (
        <Button variant="secondary" onClick={() => navigate("settings")}>
          {" "}
          {available ? "Bật AI trong cài đặt" : "Cài đặt AI"}
        </Button>
      )}
    </Card>
  );
}
export default function Dashboard({
  data,
  revision,
  open,
  navigate,
  aiAvailable,
}) {
  const period = usePeriod(),
    { data: s, error } = useSummary(period, revision);
  const recent = data.transactions
    .filter(
      (t) =>
        t.transaction_date >= period.from && t.transaction_date <= period.to,
    )
    .slice(0, 5);
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Tổng quan</h1>
          <p>{dateLabel(TODAY())}</p>
        </div>
        <Button icon={Plus} onClick={() => open("transactions")}>
          Giao dịch mới
        </Button>
      </div>
      <Period period={period} />
      <ErrorBox text={error} />
      {!s && !error ? (
        <Loading />
      ) : (
        s && (
          <>
            <Kpis s={s} />
            <div className="dashboard-grid">
              <Card title="Dòng tiền">
                <FlowChart timeline={s.timeline} />
              </Card>
              <Card title="Cơ cấu chi tiêu">
                <CategoryChart categories={s.categories} data={data} />
              </Card>
              <Card
                title="Giao dịch gần đây"
                action={
                  <button
                    className="text-btn"
                    onClick={() => navigate("transactions")}
                  >
                    Xem tất cả <ArrowRight size={15} />
                  </button>
                }
              >
                {recent.length ? (
                  <div className="recent-list">
                    {recent.map((t) => (
                      <div key={t.id}>
                        <div className={"transaction-icon " + t.type}>
                          {t.type === "income" ? (
                            <ArrowDownLeft />
                          ) : (
                            <ArrowUpRight />
                          )}
                        </div>
                        <div className="grow">
                          <strong>{t.title}</strong>
                          <small>
                            {t.category} · {dateLabel(t.transaction_date)}
                          </small>
                        </div>
                        <b
                          className={
                            t.type === "income" ? "green-text" : "orange-text"
                          }
                        >
                          {t.type === "income" ? "+" : "−"}
                          {MONEY(t.amount)}
                        </b>
                      </div>
                    ))}
                  </div>
                ) : (
                  <Empty text="Chưa có giao dịch" />
                )}
              </Card>
              <InsightCard
                key={period.from + period.to}
                s={s}
                period={period}
                enabled={data.preferences.ai_enabled}
                available={aiAvailable}
                navigate={navigate}
              />
              <Card
                title="Ngân sách tháng đầu kỳ"
                action={
                  <button
                    className="text-btn"
                    onClick={() => navigate("budgets")}
                  >
                    Chi tiết <ArrowRight size={15} />
                  </button>
                }
              >
                <BudgetProgress
                  rows={s.budgets}
                  threshold={data.preferences.alert_percent}
                  onClick={() => open("budgets")}
                />
              </Card>
              <Card title="Việc sắp đến">
                <div className="recent-list">
                  {data.reminders
                    .filter((r) => !r.done)
                    .sort((a, b) => a.due_date.localeCompare(b.due_date))
                    .slice(0, 5)
                    .map((r) => (
                      <div key={r.id}>
                        <div className="transaction-icon">
                          <CalendarDays />
                        </div>
                        <div className="grow">
                          <strong>{r.title}</strong>
                          <small>{dateLabel(r.due_date)}</small>
                        </div>
                        <Pill color={r.due_date <= TODAY() ? "orange" : ""}>
                          {r.due_date <= TODAY() ? "Đến hạn" : "Sắp tới"}
                        </Pill>
                      </div>
                    ))}
                </div>
                {!data.reminders.some((r) => !r.done) && (
                  <Empty text="Không có nhắc nhở đang chờ" />
                )}
              </Card>
            </div>
          </>
        )
      )}
    </>
  );
}
