import { useState, useEffect, useCallback, useRef } from "react";
import { collectNewNotifications, createNotificationSound } from "./notification-live";
import {
  Wallet,
  LayoutDashboard,
  ArrowLeftRight,
  Target,
  CalendarDays,
  Repeat2,
  Bell,
  ChartNoAxesCombined,
  Tags,
  Settings as SettingsIcon,
  LogOut,
  Menu,
  X,
  Plus,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Volume2,
  VolumeX,
} from "lucide-react";
import { init, api, saveRow, removeRow } from "./api";
import { Auth } from "./components/Auth";
import { Button, Modal, Loading, ErrorBox } from "./components/UI";
import { RowForm } from "./components/Forms";
import Dashboard from "./pages/Dashboard";
import Transactions from "./pages/Transactions";
import { Budgets, Calendar, Recurring } from "./pages/Manage";
import { Notifications, Reports, Categories, Settings } from "./pages/Other";
const nav = [
  ["dashboard", "Tổng quan", LayoutDashboard],
  ["transactions", "Giao dịch", ArrowLeftRight],
  ["budgets", "Ngân sách", Target],
  ["calendar", "Lịch tài chính", CalendarDays],
  ["recurring", "Định kỳ", Repeat2],
  ["reports", "Báo cáo", ChartNoAxesCombined],
  ["notifications", "Thông báo", Bell],
  ["categories", "Danh mục", Tags],
  ["settings", "Cài đặt", SettingsIcon],
];
const titles = {
  transactions: "giao dịch",
  budgets: "ngân sách",
  recurring_rules: "lịch định kỳ",
  reminders: "nhắc nhở",
  categories: "danh mục",
};
function Workspace({ session, supabase, aiAvailable }) {
  const [page, setPage] = useState(() =>
      nav.some((n) => n[0] === location.hash.slice(1))
        ? location.hash.slice(1)
        : "dashboard",
    ),
    [data, setData] = useState(null),
    [revision, setRevision] = useState(0),
    [error, setError] = useState(""),
    [dialog, setDialog] = useState(null),
    [deletion, setDeletion] = useState(null),
    [busy, setBusy] = useState(false),
    [toast, setToast] = useState(null),
    [mobile, setMobile] = useState(false),
    [refreshing, setRefreshing] = useState(false),
    [liveToast, setLiveToast] = useState(null),
    [soundEnabled, setSoundEnabled] = useState(true);
  const seenNotifications = useRef(null), sound = useRef(null), reloadSequence = useRef(0);
  const notify = useCallback(
    (text, type = "success") => setToast({ text, type }),
    [],
  );
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(t);
  }, [toast]);
  const reload = useCallback(async (silent = false) => {
    const sequence = ++reloadSequence.current;
    if (!silent) setRefreshing(true);
    try {
      const d = await api("/data");
      if (sequence !== reloadSequence.current) return;
      setData(d);
      setError("");
      setRevision((r) => r + 1);
    } catch (e) {
      if (sequence === reloadSequence.current) setError(e.message);
    } finally {
      if (!silent) setRefreshing(false);
    }
  }, []);
  useEffect(() => {
    reload();
    const id = setInterval(() => {
      if (document.visibilityState === "visible") reload(true);
    }, 30000);
    return () => clearInterval(id);
  }, [reload]);
  useEffect(() => {
    let timer;
    const onChange = () => {
      clearTimeout(timer);
      timer = setTimeout(() => reload(true), 75);
    };
    const filter = { schema: "public", table: "notifications", filter: "user_id=eq." + session.user.id };
    const channel = supabase.channel("notifications:" + session.user.id)
      .on("postgres_changes", { ...filter, event: "INSERT" }, onChange)
      .on("postgres_changes", { ...filter, event: "UPDATE" }, onChange)
      .subscribe((status) => { if (status === "SUBSCRIBED") onChange(); });
    return () => {
      clearTimeout(timer);
      supabase.removeChannel(channel).catch(() => {});
    };
  }, [supabase, session.user.id, reload]);
  useEffect(() => {
    const player = createNotificationSound();
    sound.current = player;
    const unlock = () => { void player.unlock(); };
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      player.close();
      sound.current = null;
    };
  }, []);
  useEffect(() => {
    if (!data) return;
    if (!seenNotifications.current) {
      seenNotifications.current = new Set(data.notifications.map((n) => n.id));
      return;
    }
    const fresh = collectNewNotifications(seenNotifications.current, data.notifications);
    if (!fresh.length) return;
    setLiveToast(fresh.length === 1
      ? fresh[0].title + ": " + fresh[0].message
      : "Có " + fresh.length + " thông báo mới");
    if (soundEnabled) sound.current?.play();
  }, [data, soundEnabled]);
  useEffect(() => {
    if (!liveToast) return;
    const timer = setTimeout(() => setLiveToast(null), 7000);
    return () => clearTimeout(timer);
  }, [liveToast]);
  useEffect(() => {
    const listener = () => {
      const k = location.hash.slice(1);
      if (nav.some((n) => n[0] === k)) setPage(k);
    };
    window.addEventListener("hashchange", listener);
    return () => window.removeEventListener("hashchange", listener);
  }, []);
  function navigate(k) {
    location.hash = k;
    setPage(k);
    setMobile(false);
    window.scrollTo(0, 0);
  }
  const close = useCallback(() => setDialog(null), []);
  const open = (table, row = null, date = null) =>
    setDialog({ table, row, date });
  const remove = (table, row) => setDeletion({ table, row });
  async function save(row) {
    await saveRow(dialog.table, row);
    close();
    notify("Đã lưu " + titles[dialog.table] + ".");
    await reload();
  }
  async function del() {
    setBusy(true);
    try {
      await removeRow(deletion.table, deletion.row.id);
      setDeletion(null);
      notify("Đã xóa dữ liệu.");
      await reload();
    } catch (e) {
      notify(e.message, "error");
    } finally {
      setBusy(false);
    }
  }
  const name =
      data?.profile.full_name ||
      session.user.user_metadata?.full_name ||
      session.user.email,
    unread = data?.notifications.filter((n) => !n.is_read).length || 0;
  const props = {
    data,
    revision,
    open,
    remove,
    reload,
    notify,
    navigate,
    session,
    aiAvailable,
  };
  const pages = {
      dashboard: Dashboard,
      transactions: Transactions,
      budgets: Budgets,
      calendar: Calendar,
      recurring: Recurring,
      reports: Reports,
      notifications: Notifications,
      categories: Categories,
      settings: Settings,
    },
    Page = pages[page];
  return (
    <div className="app">
      <aside className={"sidebar " + (mobile ? "mobile-open" : "")}>
        <div className="brand">
          <span className="brand-mark">
            <Wallet size={22} />
          </span>
          <span>SmartExpense</span>
          <button
            className="icon-btn mobile-close"
            aria-label="Đóng menu"
            onClick={() => setMobile(false)}
          >
            <X />
          </button>
        </div>
        <nav>
          {nav.map(([k, label, Icon]) => (
            <button
              key={k}
              className={page === k ? "active" : ""}
              onClick={() => navigate(k)}
            >
              <Icon size={20} />
              <span>{label}</span>
              {k === "notifications" && unread > 0 && (
                <b className="nav-badge">{unread}</b>
              )}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="account">
            <div className="avatar">{name?.[0]?.toUpperCase()}</div>
            <div>
              <strong>{name}</strong>
              <small>{session.user.email}</small>
            </div>
          </div>
          <button className="logout" onClick={() => supabase.auth.signOut()}>
            <LogOut size={18} /> Đăng xuất
          </button>
        </div>
      </aside>
      {mobile && (
        <div className="mobile-overlay" onClick={() => setMobile(false)} />
      )}
      <main className="main">
        <header className="topbar">
          <div className="toolbar">
            <button
              className="icon-btn menu-toggle"
              aria-label="Mở menu"
              onClick={() => setMobile(true)}
            >
              <Menu />
            </button>
            <span className="breadcrumb">
              {nav.find((n) => n[0] === page)?.[1]}
            </span>
          </div>
          <div className="toolbar">
            <button
              className="icon-btn"
              aria-label="Làm mới"
              disabled={refreshing}
              onClick={() => reload()}
            >
              <RefreshCw size={19} className={refreshing ? "spin" : ""} />
            </button>
            <button
              className="icon-btn"
              aria-label={soundEnabled ? "Tắt âm báo" : "Bật âm báo"}
              title={soundEnabled ? "Tắt âm báo" : "Bật âm báo"}
              onClick={() => setSoundEnabled((v) => !v)}
            >
              {soundEnabled ? <Volume2 size={20} /> : <VolumeX size={20} />}
            </button>
            <button
              className="icon-btn bell-button"
              aria-label="Thông báo"
              onClick={() => navigate("notifications")}
            >
              <Bell size={21} />
              {unread > 0 && <i />}
            </button>
            <button
              className="avatar tiny"
              aria-label="Cài đặt tài khoản"
              onClick={() => navigate("settings")}
            >
              {name?.[0]?.toUpperCase()}
            </button>
          </div>
        </header>
        <div className="content">
          <ErrorBox text={error} />
          {data ? (
            <Page key={page} {...props} />
          ) : !error ? (
            <Loading />
          ) : (
            <Button onClick={() => reload()}>Thử lại</Button>
          )}
        </div>
      </main>
      {dialog && data && (
        <Modal
          title={(dialog.row?.id ? "Sửa " : "Thêm ") + titles[dialog.table]}
          onClose={close}
        >
          <RowForm
            key={dialog.table + (dialog.row?.id || "new")}
            table={dialog.table}
            row={dialog.row}
            date={dialog.date}
            data={data}
            onSave={save}
            onCancel={close}
          />
        </Modal>
      )}
      {deletion && (
        <Modal title="Xác nhận xóa" onClose={() => !busy && setDeletion(null)}>
          <p>
            Xóa {titles[deletion.table]} “
            {deletion.row.title || deletion.row.name || deletion.row.category}”?
            Thao tác không thể hoàn tác.
          </p>
          <div className="form-actions">
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => setDeletion(null)}
            >
              Hủy
            </Button>
            <Button variant="danger" disabled={busy} onClick={del}>
              {busy ? "Đang xóa…" : "Xóa"}
            </Button>
          </div>
        </Modal>
      )}
      {liveToast && (
        <div className="toast notification-toast" role="status" aria-live="polite">
          <Bell size={20} />
          <span>{liveToast}</span>
          <button className="icon-btn" aria-label="Xem thông báo mới" onClick={() => {setLiveToast(null); navigate("notifications");}}>Xem</button>
          <button className="icon-btn" aria-label="Đóng thông báo mới" onClick={() => setLiveToast(null)}><X size={17} /></button>
        </div>
      )}
      {toast && (
        <div className={"toast " + toast.type} role="status">
          {toast.type === "error" ? (
            <AlertCircle size={20} />
          ) : (
            <CheckCircle2 size={20} />
          )}
          <span>{toast.text}</span>
          <button
            className="icon-btn"
            aria-label="Đóng thông báo"
            onClick={() => setToast(null)}
          >
            <X size={17} />
          </button>
        </div>
      )}
    </div>
  );
}
export default function App() {
  const [config, setConfig] = useState(null),
    [session, setSession] = useState(undefined),
    [error, setError] = useState("");
  useEffect(() => {
    let live = true,
      sub;
    init()
      .then(async (c) => {
        if (!live) return;
        setConfig(c);
        const { data } = await c.supabase.auth.getSession();
        if (live) setSession(data.session);
        sub = c.supabase.auth.onAuthStateChange((_, s) => live && setSession(s))
          .data.subscription;
      })
      .catch((e) => live && setError(e.message));
    return () => {
      live = false;
      sub?.unsubscribe();
    };
  }, []);
  if (error)
    return (
      <div className="startup">
        <span className="brand-mark">
          <Wallet />
        </span>
        <h1>SmartExpense</h1>
        <ErrorBox text={error} />
        <Button onClick={() => location.reload()}>Thử lại</Button>
      </div>
    );
  if (!config || session === undefined) return <Loading />;
  return session ? (
    <Workspace key={session.user.id} session={session} {...config} />
  ) : (
    <Auth supabase={config.supabase} />
  );
}
