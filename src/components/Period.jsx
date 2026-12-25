import { useState, useEffect } from "react";
import { api } from "../api";
import { periodRange, TODAY, dateLabel } from "../../shared/finance.js";
export function usePeriod() {
  const [kind, setKind] = useState("month"),
    [anchor, setAnchor] = useState(TODAY());
  const [from, to] = periodRange(kind, anchor);
  return { kind, setKind, anchor, setAnchor, from, to };
}
export function Period({ period: p }) {
  return (
    <div className="period">
      <select
        aria-label="Kỳ báo cáo"
        value={p.kind}
        onChange={(e) => p.setKind(e.target.value)}
      >
        <option value="day">Ngày</option>
        <option value="month">Tháng</option>
        <option value="quarter">Quý</option>
        <option value="year">Năm</option>
      </select>
      <input
        aria-label="Ngày trong kỳ"
        type="date"
        value={p.anchor}
        onChange={(e) => e.target.value && p.setAnchor(e.target.value)}
      />
      <span>
        {dateLabel(p.from)} – {dateLabel(p.to)}
      </span>
    </div>
  );
}
export function useSummary(period, revision) {
  const [snapshot, setSnapshot] = useState(null),
    [error, setError] = useState("");
  const key = period.from + "|" + period.to;
  useEffect(() => {
    let live = true;
    setError("");
    api("/summary?from=" + period.from + "&to=" + period.to)
      .then((x) => live && setSnapshot({ key, data: x }))
      .catch((e) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [period.from, period.to, revision]);
  return { data: snapshot?.key === key ? snapshot.data : null, error };
}
