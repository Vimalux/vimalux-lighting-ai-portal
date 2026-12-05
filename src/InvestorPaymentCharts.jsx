import React, { useState } from "react";
import { investorPaymentTimeline } from "./investorReportModel.js";
import { investorT } from "./investorReportCopy.js";

export default function InvestorPaymentCharts({ model }) {
  const [delay, setDelay] = useState(3);
  const t = investorT(model.language);
  const horizon = model.months + 6;
  const series = [investorPaymentTimeline(model, 0, horizon), investorPaymentTimeline(model, delay, horizon)];
  const format = value => new Intl.NumberFormat({ da: "da-DK", it: "it-IT", es: "es-ES", en: "en-GB" }[model.language], { maximumFractionDigits: 0 }).format(value);
  return <div data-investor-payment-charts>
    <label>{t.delayChoice} <select value={delay} onChange={event => setDelay(Number(event.target.value))}>{[3, 6].map(months => <option value={months} key={months}>{months} {t.months}</option>)}</select></label>
    {["receipt", "cumulativeNet"].map(kind => {
      const min = kind === "receipt" ? 0 : -model.principal;
      const max = kind === "receipt" ? model.monthlyPayment * 1.15 : Math.max(model.grossInterest, model.principal * .1);
      const x = month => 100 + month / horizon * 620;
      const y = value => 195 - (value - min) / (max - min) * 160;
      const title = kind === "receipt" ? t.monthlyChart : t.cumulativeChart;
      return <figure key={kind} style={{ margin: "18px 0" }}><figcaption>{title} ({model.currency})</figcaption><svg viewBox="0 0 760 235" role="img" aria-label={title} style={{ width: "100%", maxWidth: 960 }}>
        {[min, (min + max) / 2, max].map(value => <g key={value}><line x1="100" x2="720" y1={y(value)} y2={y(value)} stroke="#dce5e8"/><text x="92" y={y(value) + 4} textAnchor="end" fontSize="12">{format(value)}</text></g>)}
        {kind === "cumulativeNet" && <line x1="100" x2="720" y1={y(0)} y2={y(0)} stroke="#64748b" strokeDasharray="4 4"/>}
        {series.map((row, index) => <polyline key={index} fill="none" stroke={index ? "#b45309" : "#0f766e"} strokeWidth="2.5" strokeDasharray={index ? "6 4" : undefined} points={row.points.flatMap((point, i) => kind === "receipt" && i ? [`${x(point.month)},${y(row.points[i - 1].receipt)}`, `${x(point.month)},${y(point.receipt)}`] : [`${x(point.month)},${y(point[kind])}`]).join(" ")}/>)}
        {[0, Math.round(horizon / 2), horizon].map(month => <text key={month} x={x(month)} y="215" textAnchor="middle" fontSize="12">{month}</text>)}
        <text x="410" y="233" textAnchor="middle" fontSize="12">{t.month}</text>
      </svg></figure>;
    })}
    <p><span style={{ color: "#0f766e" }}>— {t.onTime}</span> · <span style={{ color: "#b45309" }}>– – {t.delayed}: {delay} {t.months}</span></p>
    <p>{t.recovery}: {t.onTime} {series[0].recoveryMonth} · {t.delayed} {series[1].recoveryMonth} ({t.month})</p>
    <p className="hint">{t.delayHint}</p>
  </div>;
}
