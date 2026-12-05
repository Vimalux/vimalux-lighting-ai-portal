import { investorPaymentTimeline } from "./investorReportModel.js";

export function drawInvestorPaymentCharts(doc, model, t, number) {
  const horizon = model.months + 6;
  const series = [0, 3, 6].map(delay => investorPaymentTimeline(model, delay, horizon));
  const colors = [[15, 118, 110], [180, 83, 9], [109, 40, 217]];
  for (const [kind, top, height, title] of [["receipt", 42, 43, t.monthlyChart], ["cumulativeNet", 122, 49, t.cumulativeChart]]) {
    doc.setTextColor(22, 61, 96); doc.setFontSize(10); doc.text(`${title} (${model.currency})`, 14, top - 8);
    const min = kind === "receipt" ? 0 : -model.principal;
    const max = kind === "receipt" ? model.monthlyPayment * 1.12 : Math.max(model.grossInterest, model.principal * .1);
    const x = month => 42 + month / horizon * 152;
    const y = value => top + height - (value - min) / (max - min) * height;
    doc.setFontSize(7); doc.setLineWidth(.2);
    for (const value of [min, (min + max) / 2, max]) {
      doc.setDrawColor(220, 229, 232); doc.line(42, y(value), 194, y(value));
      doc.text(number(value), 39, y(value) + 1, { align: "right" });
    }
    if (kind === "cumulativeNet") { doc.setDrawColor(100); doc.setLineDashPattern([1, 1], 0); doc.line(42, y(0), 194, y(0)); }
    for (const [index, row] of series.entries()) {
      doc.setDrawColor(...colors[index]); doc.setLineWidth(.5); doc.setLineDashPattern(index ? [index + 1, 1] : [], 0);
      for (let i = 1; i < row.points.length; i++) {
        const previous = row.points[i - 1], current = row.points[i];
        if (kind === "receipt") { doc.line(x(previous.month), y(previous.receipt), x(current.month), y(previous.receipt)); doc.line(x(current.month), y(previous.receipt), x(current.month), y(current.receipt)); }
        else doc.line(x(previous.month), y(previous[kind]), x(current.month), y(current[kind]));
      }
    }
    doc.setLineDashPattern([], 0); doc.setTextColor(22, 61, 96);
    for (const month of [0, Math.round(horizon / 2), horizon]) doc.text(String(month), x(month), top + height + 5, { align: "center" });
    doc.text(t.month, 118, top + height + 10, { align: "center" });
  }
  doc.setFontSize(8);
  for (const [index, row] of series.entries()) {
    doc.setTextColor(...colors[index]);
    doc.text(index ? `${row.delayMonths} ${t.months}` : t.onTime, 42 + index * 55, 102);
  }
  doc.setTextColor(22, 61, 96); doc.setFontSize(8);
  doc.text(`${t.recovery}: ${series.map(row => `${row.delayMonths}m: ${row.recoveryMonth}`).join(" | ")}`, 14, 190);
}
