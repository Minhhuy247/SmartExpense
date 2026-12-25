import { useState, useEffect, useRef } from "react";
import {
  Plus,
  Search,
  Upload,
  Download,
  Sparkles,
  Mic,
  MicOff,
  Trash2,
  Edit3,
  ArrowDownLeft,
  ArrowUpRight,
} from "lucide-react";
import {
  MONEY,
  dateLabel,
  categoriesFor,
  transactionKey,
  dateOK,
  TODAY,
} from "../../shared/finance.js";
import {
  Button,
  Card,
  Empty,
  Field,
  Modal,
  ErrorBox,
  Pill,
} from "../components/UI";
import { api } from "../api";
import { csvExport, excelExport, readImport } from "../export";
function Review({ items, setItems, data, onDone, notify }) {
  const [skip, setSkip] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const known = new Set(data.transactions.map(transactionKey)),
    seen = new Set();
  const checked = items.map((t) => {
    const key = transactionKey(t),
      dup = known.has(key) || seen.has(key);
    seen.add(key);
    return {
      dup,
      valid:
        !!t.title.trim() &&
        t.title.length <= 160 &&
        Number.isSafeInteger(Number(t.amount)) &&
        Number(t.amount) > 0 &&
        Number(t.amount) <= 999999999999 &&
        dateOK(t.transaction_date) &&
        categoriesFor(data, t.type).some((c) => c.name === t.category) &&
        ["income", "expense"].includes(t.type),
    };
  });
  const set = (i, k, v) =>
    setItems((xs) =>
      xs.map((x, j) =>
        i === j
          ? {
              ...x,
              [k]: v,
              ...(k === "type"
                ? { category: categoriesFor(data, v)[0]?.name || "" }
                : {}),
            }
          : x,
      ),
    );
  async function save() {
    setBusy(true);
    setError("");
    try {
      const r = await api("/transactions/batch", "POST", {
        items,
        skipDuplicates: skip,
      });
      notify(
        "Đã lưu " +
          r.count +
          " giao dịch" +
          (r.skipped ? ", bỏ qua " + r.skipped + " dòng trùng." : "."),
      );
      await onDone();
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }
  return (
    <div className="review">
      <div className="review-summary">
        <strong>{items.length} giao dịch</strong>
        <label className="check">
          <input
            type="checkbox"
            checked={skip}
            onChange={(e) => setSkip(e.target.checked)}
          />{" "}
          Bỏ qua dòng trùng
        </label>
      </div>
      {items.map((t, i) => (
        <div className="review-row" key={i}>
          <div className="review-row-head">
            <Pill
              color={
                checked[i].valid
                  ? checked[i].dup
                    ? "orange"
                    : "green"
                  : "orange"
              }
            >
              {!checked[i].valid
                ? "Cần sửa"
                : checked[i].dup
                  ? "Có thể trùng"
                  : "Hợp lệ"}
            </Pill>
            <button
              className="icon-btn"
              aria-label="Bỏ giao dịch"
              onClick={() => setItems((xs) => xs.filter((_, j) => i !== j))}
            >
              <Trash2 size={15} />
            </button>
          </div>
          <div className="form-grid">
            <Field label="Tên">
              <input
                value={t.title}
                onChange={(e) => set(i, "title", e.target.value)}
              />
            </Field>
            <Field label="Số tiền">
              <input
                type="number"
                value={Number.isNaN(t.amount) ? "" : t.amount}
                onChange={(e) => set(i, "amount", e.target.value)}
                min="1"
              />
            </Field>
            <Field label="Loại">
              <select
                value={t.type}
                onChange={(e) => set(i, "type", e.target.value)}
              >
                <option value="">Chọn loại</option>
                <option value="expense">Chi tiêu</option>
                <option value="income">Thu nhập</option>
              </select>
            </Field>
            <Field label="Danh mục">
              <select
                value={t.category}
                onChange={(e) => set(i, "category", e.target.value)}
              >
                <option value="">Chọn danh mục</option>
                {categoriesFor(data, t.type).map((c) => (
                  <option key={c.type + c.name}>{c.name}</option>
                ))}
              </select>
            </Field>
            <Field label="Ngày">
              <input
                type="date"
                value={t.transaction_date}
                onChange={(e) => set(i, "transaction_date", e.target.value)}
              />
            </Field>
            <Field label="Ghi chú">
              <input
                value={t.note || ""}
                onChange={(e) => set(i, "note", e.target.value)}
              />
            </Field>
          </div>
        </div>
      ))}
      <ErrorBox text={error} />
      <Button
        disabled={busy || !items.length || checked.some((x) => !x.valid)}
        onClick={save}
      >
        {busy ? "Đang lưu…" : "Xác nhận lưu giao dịch"}
      </Button>
    </div>
  );
}
export function Intake({ mode, data, close, reload, notify, aiAvailable }) {
  const [text, setText] = useState(""),
    [items, setItems] = useState([]),
    [error, setError] = useState(""),
    [warnings, setWarnings] = useState([]),
    [busy, setBusy] = useState(false),
    [listening, setListening] = useState(false);
  const speech = useRef(null),
    Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  useEffect(() => () => speech.current?.abort(), []);
  function voice() {
    if (!Speech) {
      setError("Trình duyệt không hỗ trợ nhận giọng nói. Hãy nhập văn bản.");
      return;
    }
    if (listening) {
      speech.current?.stop();
      return;
    }
    const r = new Speech();
    r.lang = "vi-VN";
    r.continuous = false;
    r.interimResults = false;
    r.onresult = (e) =>
      setText((x) =>
        (
          x +
          " " +
          Array.from(e.results)
            .map((r) => r[0].transcript)
            .join(" ")
        ).trim(),
      );
    r.onerror = (e) => {
      setListening(false);
      setError(
        "Không nhận được giọng nói. Kiểm tra quyền microphone và kết nối.",
      );
    };
    r.onend = () => setListening(false);
    speech.current = r;
    try {
      r.start();
      setListening(true);
      setError("");
    } catch {
      setError("Không thể mở microphone.");
    }
  }
  async function parse() {
    setError("");
    setBusy(true);
    try {
      const r = await api("/ai/extract", "POST", { text });
      setItems(r.items);
      setWarnings(r.warnings);
      if (!r.items.length) setError("Không tìm thấy giao dịch hợp lệ.");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function load(e) {
    const file = e.target.files[0];
    if (!file) return;
    setError("");
    setBusy(true);
    try {
      setItems(await readImport(file));
      setWarnings([]);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      wide
      title={mode === "ai" ? "Nhập giao dịch bằng AI" : "Nhập tệp giao dịch"}
      onClose={close}
    >
      <div className="form">
        {mode === "ai" ? (
          <>
            <Field label="Nội dung giao dịch">
              <textarea
                rows={4}
                maxLength={3000}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Hôm nay ăn trưa 45 nghìn, đổ xăng 60 nghìn"
              />
            </Field>
            <div className="toolbar">
              <Button
                variant="secondary"
                icon={listening ? MicOff : Mic}
                onClick={voice}
              >
                {listening ? "Dừng ghi âm" : "Giọng nói"}
              </Button>
              <Button
                icon={Sparkles}
                disabled={
                  !text.trim() ||
                  busy ||
                  !aiAvailable ||
                  !data.preferences.ai_enabled
                }
                onClick={parse}
              >
                {busy ? "Đang xử lý…" : "Phân tích"}
              </Button>
            </div>
            {!data.preferences.ai_enabled && (
              <p className="muted">
                Bật AI trong Cài đặt trước khi gửi nội dung.
              </p>
            )}
            {!aiAvailable && (
              <p className="muted">Dịch vụ AI chưa được cấu hình.</p>
            )}
          </>
        ) : (
          <>
            <Field label="Tệp CSV hoặc Excel">
              <input
                type="file"
                accept=".csv,.xlsx"
                onChange={load}
                disabled={busy}
              />
            </Field>
            <button className="text-btn" onClick={() => csvExport([])}>
              Tải mẫu CSV
            </button>
          </>
        )}
        {warnings.map((w, i) => (
          <p key={i} className="warning">
            {w}
          </p>
        ))}
        <ErrorBox text={error} />
        {items.length > 0 && (
          <Review
            items={items}
            setItems={setItems}
            data={data}
            notify={notify}
            onDone={async () => {
              close();
              await reload();
            }}
          />
        )}
      </div>
    </Modal>
  );
}
export default function Transactions({
  data,
  open,
  remove,
  reload,
  notify,
  aiAvailable,
}) {
  const [query, setQuery] = useState(""),
    [type, setType] = useState("all"),
    [cat, setCat] = useState(""),
    [start, setStart] = useState(""),
    [end, setEnd] = useState(""),
    [sort, setSort] = useState("new"),
    [page, setPage] = useState(1),
    [intake, setIntake] = useState(""),
    [exporting, setExporting] = useState(false);
  const rows = data.transactions
    .filter(
      (t) =>
        (type === "all" || t.type === type) &&
        (!cat || t.category === cat) &&
        (!start || t.transaction_date >= start) &&
        (!end || t.transaction_date <= end) &&
        [t.title, t.category, t.note]
          .join(" ")
          .toLocaleLowerCase("vi")
          .includes(query.toLocaleLowerCase("vi")),
    )
    .sort((a, b) =>
      sort === "amount"
        ? Number(b.amount) - Number(a.amount)
        : sort === "old"
          ? a.transaction_date.localeCompare(b.transaction_date)
          : b.transaction_date.localeCompare(a.transaction_date),
    );
  const pages = Math.max(1, Math.ceil(rows.length / 15)),
    active = Math.min(page, pages);
  const change = (setter) => (e) => {
    setter(e.target.value);
    setPage(1);
  };
  const exportX = async () => {
    setExporting(true);
    try {
      await excelExport(rows);
    } catch (e) {
      notify(e.message, "error");
    } finally {
      setExporting(false);
    }
  };
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Giao dịch</h1>
          <p>{rows.length} giao dịch</p>
        </div>
        <div className="toolbar">
          <Button
            variant="secondary"
            icon={Sparkles}
            onClick={() => setIntake("ai")}
          >
            Nhập AI
          </Button>
          <Button icon={Plus} onClick={() => open("transactions")}>
            Thêm giao dịch
          </Button>
        </div>
      </div>
      <Card>
        <div className="filters">
          <div className="search">
            <Search size={18} />
            <input
              placeholder="Tìm giao dịch"
              value={query}
              onChange={change(setQuery)}
            />
          </div>
          <select
            aria-label="Loại"
            value={type}
            onChange={(e) => {
              setType(e.target.value);
              setCat("");
              setPage(1);
            }}
          >
            <option value="all">Tất cả loại</option>
            <option value="expense">Chi tiêu</option>
            <option value="income">Thu nhập</option>
          </select>
          <select aria-label="Danh mục" value={cat} onChange={change(setCat)}>
            <option value="">Tất cả danh mục</option>
            {[
              ...new Set(
                categoriesFor(data, type === "all" ? null : type).map(
                  (c) => c.name,
                ),
              ),
            ].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <select aria-label="Sắp xếp" value={sort} onChange={change(setSort)}>
            <option value="new">Mới nhất</option>
            <option value="old">Cũ nhất</option>
            <option value="amount">Số tiền giảm dần</option>
          </select>
          <Field label="Từ ngày">
            <input type="date" value={start} onChange={change(setStart)} />
          </Field>
          <Field label="Đến ngày">
            <input type="date" value={end} onChange={change(setEnd)} />
          </Field>
          <div className="toolbar">
            <Button
              variant="secondary"
              icon={Upload}
              onClick={() => setIntake("import")}
            >
              Nhập tệp
            </Button>
            <Button
              variant="secondary"
              icon={Download}
              onClick={() => csvExport(rows)}
            >
              CSV
            </Button>
            <Button
              variant="secondary"
              disabled={exporting}
              icon={Download}
              onClick={exportX}
            >
              Excel
            </Button>
          </div>
        </div>
        {start && end && start > end ? (
          <ErrorBox text="Khoảng ngày không hợp lệ." />
        ) : rows.length ? (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Giao dịch</th>
                    <th>Danh mục</th>
                    <th>Ngày</th>
                    <th className="right">Số tiền</th>
                    <th className="right">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.slice((active - 1) * 15, active * 15).map((t) => (
                    <tr key={t.id}>
                      <td>
                        <div className="table-title">
                          <span className={"transaction-icon " + t.type}>
                            {t.type === "income" ? (
                              <ArrowDownLeft size={19} />
                            ) : (
                              <ArrowUpRight size={19} />
                            )}
                          </span>
                          <div>
                            <strong>{t.title}</strong>
                            {t.note && <small>{t.note}</small>}
                            {t.occurrence_key && <small>Định kỳ</small>}
                          </div>
                        </div>
                      </td>
                      <td>
                        <Pill>{t.category}</Pill>
                      </td>
                      <td>{dateLabel(t.transaction_date)}</td>
                      <td
                        className={
                          "right " +
                          (t.type === "income" ? "green-text" : "orange-text")
                        }
                      >
                        <b>
                          {t.type === "income" ? "+" : "−"}
                          {MONEY(t.amount)}
                        </b>
                      </td>
                      <td>
                        <div className="row-actions">
                          <button
                            className="icon-btn"
                            aria-label="Sửa"
                            onClick={() => open("transactions", t)}
                          >
                            <Edit3 size={16} />
                          </button>
                          <button
                            className="icon-btn danger-text"
                            aria-label="Xóa"
                            onClick={() => remove("transactions", t)}
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="pagination">
              <span>
                Trang {active}/{pages}
              </span>
              <Button
                variant="secondary"
                disabled={active === 1}
                onClick={() => setPage(active - 1)}
              >
                Trước
              </Button>
              <Button
                variant="secondary"
                disabled={active === pages}
                onClick={() => setPage(active + 1)}
              >
                Sau
              </Button>
            </div>
          </>
        ) : (
          <Empty text="Không tìm thấy giao dịch" />
        )}
      </Card>
      {intake && (
        <Intake
          mode={intake}
          data={data}
          aiAvailable={aiAvailable}
          close={() => setIntake("")}
          reload={reload}
          notify={notify}
        />
      )}
    </>
  );
}
