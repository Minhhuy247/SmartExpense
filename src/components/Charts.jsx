import { MONEY, shortMoney, categoriesFor } from "../../shared/finance.js";
import { Empty } from "./UI";
export function FlowChart({ timeline }) {
  if (!timeline.some((x) => x.income || x.expense))
    return <Empty text="Chưa có giao dịch trong kỳ" />;
  const max = Math.max(...timeline.flatMap((x) => [x.income, x.expense]), 1);
  const grouped =
    timeline.length > 40
      ? timeline.reduce((acc, x, i) => {
          const k = Math.floor(i / 7);
          if (!acc[k]) acc[k] = { date: x.date, income: 0, expense: 0 };
          acc[k].income += x.income;
          acc[k].expense += x.expense;
          return acc;
        }, [])
      : timeline;
  const scale = Math.max(max, ...grouped.flatMap((x) => [x.income, x.expense]));
  return (
    <div className="flow-chart">
      <div className="chart-legend">
        <span>
          <i className="green-dot" />
          Thu nhập
        </span>
        <span>
          <i className="orange-dot" />
          Chi tiêu
        </span>
      </div>
      <div className="chart-body">
        <div className="axis">
          {[1, 0.75, 0.5, 0.25, 0].map((q) => (
            <span key={q}>{shortMoney(scale * q)}</span>
          ))}
        </div>
        <div className="bars">
          {grouped.map((x, i) => (
            <div
              className="bar-group"
              key={x.date}
              title={
                x.date +
                " · Thu " +
                MONEY(x.income) +
                " · Chi " +
                MONEY(x.expense)
              }
            >
              <div className="bar-pair">
                <i style={{ height: (x.income / scale) * 100 + "%" }} />
                <i style={{ height: (x.expense / scale) * 100 + "%" }} />
              </div>
              <small>
                {i % Math.max(1, Math.ceil(grouped.length / 7)) === 0 ||
                i === grouped.length - 1
                  ? x.date.slice(5).split("-").reverse().join("/")
                  : ""}
              </small>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
export function CategoryChart({ categories, data }) {
  if (!categories.length) return <Empty text="Chưa có chi tiêu" />;
  const total = categories.reduce((s, x) => s + x.amount, 0),
    all = categoriesFor(data, "expense");
  let current = 0;
  const colors = categories.map((c, i) => {
    const color =
        all.find((x) => x.name === c.category)?.color ||
        ["#6C8359", "#C98250", "#A49B75"][i % 3],
      start = current;
    current += (c.amount / total) * 100;
    return { color, start, end: current, ...c };
  });
  return (
    <div className="category-chart">
      <div
        className="donut"
        style={{
          background:
            "conic-gradient(" +
            colors
              .map((c) => c.color + " " + c.start + "% " + c.end + "%")
              .join(",") +
            ")",
        }}
      >
        <div>
          <small>Tổng chi</small>
          <strong>{shortMoney(total)} ₫</strong>
        </div>
      </div>
      <div className="category-legend">
        {colors.map((c) => (
          <div key={c.category}>
            <span className="legend-dot" style={{ background: c.color }} />
            <span>{c.category}</span>
            <b>{Math.round((c.amount / total) * 100)}%</b>
            <small>{MONEY(c.amount)}</small>
          </div>
        ))}
      </div>
    </div>
  );
}
