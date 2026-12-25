import { useState, useEffect } from "react";
import {
  Bell,
  CheckCheck,
  Trash2,
  Check,
  Download,
  Printer,
  Plus,
  Edit3,
  Sparkles,
  FileText,
  RefreshCw,
} from "lucide-react";
import { MONEY, dateLabel, categoriesFor } from "../../shared/finance.js";
import {
  Button,
  Card,
  Empty,
  Field,
  ErrorBox,
  Pill,
  Loading,
  Modal,
} from "../components/UI";
import { usePeriod, Period, useSummary } from "../components/Period";
import { Kpis, InsightCard } from "./Dashboard";
import { FlowChart, CategoryChart } from "../components/Charts";
import { api } from "../api";
import { excelExport } from "../export";
export function Notifications({ data, reload, notify }) {
  const [filter, setFilter] = useState("all"),
    [kind, setKind] = useState("all"),
    [busy, setBusy] = useState(false);
  const labels = {
    system: "Hệ thống",
    budget: "Ngân sách",
    recurring: "Định kỳ",
    reminder: "Nhắc nhở",
    report: "Báo cáo",
    anomaly: "Bất thường",
  };
  const rows = data.notifications.filter(
    (n) =>
      (filter === "all" || n.is_read === (filter === "read")) &&
      (kind === "all" || n.kind === kind),
  );
  async function act(action) {
    setBusy(true);
    try {
      await action();
      await reload();
    } catch (e) {
      notify(e.message, "error");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Thông báo</h1>
          <p>{data.notifications.filter((n) => !n.is_read).length} chưa đọc</p>
        </div>
        <Button
          variant="secondary"
          icon={CheckCheck}
          disabled={busy}
          onClick={() =>
            act(() => api("/notifications", "PATCH", { is_read: true }))
          }
        >
          Đọc tất cả
        </Button>
      </div>
      <Card>
        <div className="toolbar">
          <div className="segmented">
            {[
              ["all", "Tất cả"],
              ["unread", "Chưa đọc"],
              ["read", "Đã đọc"],
            ].map(([k, l]) => (
              <button
                className={filter === k ? "selected" : ""}
                key={k}
                onClick={() => setFilter(k)}
              >
                {l}
              </button>
            ))}
          </div>
          <select
            aria-label="Loại thông báo"
            value={kind}
            onChange={(e) => setKind(e.target.value)}
          >
            <option value="all">Tất cả loại</option>
            {Object.entries(labels).map(([k, v]) => (
              <option value={k} key={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        <div className="notification-list">
          {rows.map((n) => (
            <article
              key={n.id}
              className={"notification " + (!n.is_read ? "unread" : "")}
            >
              <div
                className={
                  "transaction-icon " +
                  (n.type === "warning" ? "expense" : "income")
                }
              >
                <Bell size={20} />
              </div>
              <div className="grow">
                <div className="notification-title">
                  <strong>{n.title}</strong>
                  {!n.is_read && <span className="unread-dot" />}
                  <Pill>{labels[n.kind] || "Hệ thống"}</Pill>
                </div>
                <p>{n.message}</p>
                <small>
                  {new Date(n.created_at).toLocaleString("vi-VN", {
                    timeZone: "Asia/Ho_Chi_Minh",
                  })}
                </small>
              </div>
              <div className="row-actions">
                <button
                  className="icon-btn"
                  disabled={busy}
                  aria-label={
                    n.is_read ? "Đánh dấu chưa đọc" : "Đánh dấu đã đọc"
                  }
                  onClick={() =>
                    act(() =>
                      api("/notifications", "PATCH", {
                        id: n.id,
                        is_read: !n.is_read,
                      }),
                    )
                  }
                >
                  <Check size={18} />
                </button>
                <button
                  className="icon-btn danger-text"
                  disabled={busy}
                  aria-label="Xóa thông báo"
                  onClick={() =>
                    act(() => api("/notifications/" + n.id, "DELETE"))
                  }
                >
                  <Trash2 size={18} />
                </button>
              </div>
            </article>
          ))}
        </div>
        {!rows.length && <Empty text="Không có thông báo" />}
      </Card>
    </>
  );
}
export function Reports({ data, revision, aiAvailable, navigate, notify }) {
  const period = usePeriod(),
    { data: s, error } = useSummary(period, revision),
    [saved, setSaved] = useState(null),
    [busy, setBusy] = useState(false);
  const rows = data.transactions.filter(
    (t) => t.transaction_date >= period.from && t.transaction_date <= period.to,
  );
  async function exp() {
    setBusy(true);
    try {
      await excelExport(rows, "SmartExpense-bao-cao-" + period.from, s);
    } catch (e) {
      notify(e.message, "error");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Báo cáo</h1>
          <p>Thu chi theo thời gian</p>
        </div>
        <div className="toolbar no-print">
          <Button
            variant="secondary"
            icon={Download}
            disabled={!s || busy}
            onClick={exp}
          >
            Excel
          </Button>
          <Button
            variant="secondary"
            icon={Printer}
            disabled={!s}
            onClick={() => window.print()}
          >
            In / PDF
          </Button>
        </div>
      </div>
      <Period period={period} />
      <ErrorBox text={error} />
      {s ? (
        <>
          <Kpis s={s} />
          <div className="dashboard-grid">
            <Card title="Dòng tiền">
              <FlowChart timeline={s.timeline} />
            </Card>
            <Card title="Cơ cấu chi tiêu">
              <CategoryChart categories={s.categories} data={data} />
            </Card>
            <Card title="So sánh kỳ trước">
              <div className="detail-lines">
                <span>
                  Khoảng kỳ trước{" "}
                  <b>
                    {dateLabel(s.previous.from)} – {dateLabel(s.previous.to)}
                  </b>
                </span>
                <span>
                  Thu nhập kỳ trước <b>{MONEY(s.previous.income)}</b>
                </span>
                <span>
                  Chi tiêu kỳ trước <b>{MONEY(s.previous.expense)}</b>
                </span>
                <span>
                  Thay đổi chi tiêu{" "}
                  <b>{MONEY(s.expense - s.previous.expense)}</b>
                </span>
                <span>
                  Số giao dịch kỳ này <b>{s.count}</b>
                </span>
              </div>
            </Card>
            <InsightCard
              key={period.from + period.to}
              s={s}
              period={period}
              enabled={data.preferences.ai_enabled}
              available={aiAvailable}
              navigate={navigate}
            />
          </div>
        </>
      ) : (
        !error && <Loading />
      )}
      <Card title="Báo cáo tháng đã lưu">
        {data.monthly_reports.length ? (
          <div className="recent-list">
            {data.monthly_reports.map((r) => (
              <div key={r.id}>
                <div className="transaction-icon">
                  <FileText size={20} />
                </div>
                <div className="grow">
                  <strong>
                    Tháng {r.month.slice(0, 7).split("-").reverse().join("/")}
                  </strong>
                  <small>
                    Thu: {MONEY(r.report.income)} · Chi:{" "}
                    {MONEY(r.report.expense)}
                  </small>
                </div>
                <Button variant="secondary" onClick={() => setSaved(r)}>
                  Xem
                </Button>
              </div>
            ))}
          </div>
        ) : (
          <Empty text="Chưa có báo cáo tháng tự động" />
        )}
      </Card>
      {saved && (
        <Modal
          title={"Báo cáo " + saved.month.slice(0, 7)}
          onClose={() => setSaved(null)}
        >
          <div className="detail-lines">
            <span>
              Thu nhập <b>{MONEY(saved.report.income)}</b>
            </span>
            <span>
              Chi tiêu <b>{MONEY(saved.report.expense)}</b>
            </span>
            <span>
              Chênh lệch <b>{MONEY(saved.report.balance)}</b>
            </span>
            <span>
              Số giao dịch <b>{saved.report.transaction_count}</b>
            </span>
          </div>
          <CategoryChart
            categories={saved.report.categories || []}
            data={data}
          />
          {saved.ai_note && <p className="ai-note">{saved.ai_note}</p>}
        </Modal>
      )}
    </>
  );
}
export function Categories({ data, open, remove }) {
  const [type, setType] = useState("expense");
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Danh mục</h1>
          <p>Phân loại thu và chi</p>
        </div>
        <Button icon={Plus} onClick={() => open("categories", { type })}>
          Thêm danh mục
        </Button>
      </div>
      <Card>
        <div className="segmented">
          <button
            className={type === "expense" ? "selected" : ""}
            onClick={() => setType("expense")}
          >
            Chi tiêu
          </button>
          <button
            className={type === "income" ? "selected" : ""}
            onClick={() => setType("income")}
          >
            Thu nhập
          </button>
        </div>
        <div className="category-rows">
          {categoriesFor(data, type).map((c) => (
            <div key={c.name}>
              <span className="cat-swatch" style={{ background: c.color }} />
              <b className="grow">{c.name}</b>
              {c.id ? (
                <>
                  <button
                    className="icon-btn"
                    aria-label="Sửa danh mục"
                    onClick={() => open("categories", c)}
                  >
                    <Edit3 size={17} />
                  </button>
                  <button
                    className="icon-btn danger-text"
                    aria-label="Xóa danh mục"
                    onClick={() => remove("categories", c)}
                  >
                    <Trash2 size={17} />
                  </button>
                </>
              ) : (
                <Pill>{c.default ? "Mặc định" : "Đang sử dụng"}</Pill>
              )}
            </div>
          ))}
        </div>
      </Card>
    </>
  );
}
export function Settings({ data, session, reload, notify, aiAvailable }) {
  const [name, setName] = useState(data.profile.full_name),
    [pref, setPref] = useState({ ...data.preferences }),
    [busy, setBusy] = useState(false),
    [err, setErr] = useState("");
  const settings = [
    ["alert_near", "Cảnh báo gần hạn mức"],
    ["alert_exceeded", "Cảnh báo chạm/vượt ngân sách"],
    ["anomaly_alert", "Cảnh báo chi tiêu bất thường"],
    ["reminder_alert", "Nhắc nhở đến hạn"],
    ["monthly_summary", "Báo cáo tháng tự động"],
    ["ai_enabled", "Bật phân tích AI cục bộ (Ollama)"],
  ];
  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      await api("/profile", "PUT", { full_name: name });
      await api("/preferences", "PUT", pref);
      await reload();
      notify("Đã lưu cài đặt.");
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="page-head">
        <h1>Cài đặt</h1>
      </div>
      <form onSubmit={save} className="settings-grid">
        <Card title="Hồ sơ">
          <div className="avatar large">
            {(name || session.user.email)[0]?.toUpperCase()}
          </div>
          <Field label="Họ và tên">
            <input
              required
              maxLength={100}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
          <Field label="Email">
            <input value={session.user.email} readOnly />
          </Field>
        </Card>
        <Card title="Tuỳ chọn">
          <div className="settings-list">
            {settings.map(([k, label]) => (
              <label key={k} className="switch-row">
                <span>{label}</span>
                <input
                  type="checkbox"
                  role="switch"
                  checked={!!pref[k]}
                  onChange={(e) =>
                    setPref((p) => ({ ...p, [k]: e.target.checked }))
                  }
                />
              </label>
            ))}
          </div>
          <Field label="Ngưỡng gần hạn mức (%)">
            <input
              type="number"
              min={1}
              max={99}
              value={pref.alert_percent}
              onChange={(e) =>
                setPref((p) => ({ ...p, alert_percent: e.target.value }))
              }
              required
            />
          </Field>
          <Pill color={aiAvailable ? "green" : "orange"}>
            {aiAvailable ? "Ollama sẵn sàng" : "Ollama chưa sẵn sàng"}
          </Pill>
        </Card>
        <div className="settings-footer">
          <ErrorBox text={err} />
          <Button disabled={busy}>{busy ? "Đang lưu…" : "Lưu thay đổi"}</Button>
        </div>
      </form>
    </>
  );
}
