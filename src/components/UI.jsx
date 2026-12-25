import { useEffect, useRef } from "react";
import { X, Inbox, LoaderCircle, AlertCircle } from "lucide-react";
export function Button({
  children,
  icon: Icon,
  variant = "primary",
  className = "",
  ...rest
}) {
  return (
    <button className={"btn " + variant + " " + className} {...rest}>
      {Icon && <Icon size={17} />} {children}
    </button>
  );
}
export function Empty({ text = "Chưa có dữ liệu", children }) {
  return (
    <div className="empty">
      <Inbox size={30} />
      <p>{text}</p>
      {children}
    </div>
  );
}
export function Loading() {
  return (
    <div className="empty">
      <LoaderCircle className="spin" size={27} />
      <p>Đang tải…</p>
    </div>
  );
}
export function ErrorBox({ text }) {
  return (
    text && (
      <div role="alert" className="error">
        <AlertCircle size={18} />
        {text}
      </div>
    )
  );
}
export function Field({ label, children }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}
export function Modal({ title, children, onClose, wide = false }) {
  const ref = useRef(),
    closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const old = document.activeElement;
    const dialog = ref.current;
    dialog?.focus();
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeRef.current();
      }
      if (e.key === "Tab") {
        const items = [
          ...dialog.querySelectorAll(
            "button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href]",
          ),
        ];
        if (!items.length) return;
        if (e.shiftKey && document.activeElement === items[0]) {
          e.preventDefault();
          items.at(-1).focus();
        } else if (!e.shiftKey && document.activeElement === items.at(-1)) {
          e.preventDefault();
          items[0].focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
      old?.focus();
    };
  }, []);
  return (
    <div
      className="overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={"modal " + (wide ? "wide" : "")}
      >
        <header>
          <h2>{title}</h2>
          <button className="icon-btn" aria-label="Đóng" onClick={onClose}>
            <X size={22} />
          </button>
        </header>
        {children}
      </section>
    </div>
  );
}
export function Card({ title, action, children, className = "" }) {
  return (
    <section className={"card " + className}>
      {title && (
        <header className="card-head">
          <h2>{title}</h2>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}
export function Pill({ children, color = "" }) {
  return <span className={"pill " + color}>{children}</span>;
}
