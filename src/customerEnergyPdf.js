import autoTable from "jspdf-autotable";
import { energyBreakdown, energyLabels, energyColors } from "./customerEnergyBreakdown.js";
import { alignedTable, pdfSafeText, reportNumber } from "./reportPresentation.js";

export function energySummaryText(result, lang) {
  const m = energyBreakdown(result), l = energyLabels(lang);
  if (!m.available) return "";
  const number = (v) => reportNumber(v, 0, lang);
  return [l.currentShort + ": " + number(m.baseline) + " " + l.unit, (m.hybrid > 0 ? l.gridResidual : l.finalShort) + ": " + number(m.final) + " " + l.unit,
    (m.hybrid > 0 ? l.gridTotal : l.savedShort) + ": " + number(m.total) + " " + l.unit].join(" | ");
}

export function appendCustomerEnergyPage(doc, project, result) {
  const lang = project.language || "en", l = energyLabels(lang), m = energyBreakdown(result);
  const teal = [15, 118, 110], navy = [15, 23, 42], muted = [71, 85, 105];
  const number = (v, digits = 0) => reportNumber(v, digits, lang);
  const text = (value, x, y, options = {}) => doc.text(pdfSafeText(value), x, y, options);
  const table = typeof autoTable === "function" ? autoTable : autoTable.default;
  doc.addPage();
  doc.setFont("helvetica", "bold"); doc.setFontSize(14); doc.setTextColor(...teal);
  text(l.title, 14, 20);
  doc.setFont("helvetica", "normal"); doc.setFontSize(8.5); doc.setTextColor(...muted);
  text(l.subtitle, 14, 28, { maxWidth: 182 });
  if (!m.available) { text(l.unavailable, 14, 40); return; }

  // Two common-scale bars plus nominal context. The prior dimming is shown in
  // the nominal bar, separately from all new savings. No negative segment is hidden.
  const stackTotal = m.stack.reduce((sum, item) => sum + item.value, 0);
  const scale = Math.max(1, m.nominal, m.baseline, m.final, stackTotal);
  const bars = [
    { label: l.nominal, value: m.nominal, segments: [{ key: "baseline", value: m.baseline }, { key: "existing", value: m.existing }] },
    { label: l.baseline, value: m.baseline, segments: [{ key: "baseline", value: m.baseline }] },
    { label: m.reconciled && !m.negative ? l.composition : (m.hybrid > 0 ? l.gridResidual : l.residual), value: m.reconciled && !m.negative ? m.baseline : m.final,
      segments: m.reconciled && !m.negative ? m.stack : [{ key: "residual", value: m.final }] },
  ];
  if (!m.reconciled) bars[0].segments = [{ key: "nominal", value: m.nominal }];
  bars.forEach((bar, i) => {
    const y = 40 + i * 15;
    doc.setFont("helvetica", "normal"); doc.setFontSize(7.5); doc.setTextColor(...navy);
    text(bar.label, 14, y + 4, { maxWidth: 48 });
    let x = 65;
    for (const segment of bar.segments) {
      const w = Math.max(0, segment.value) / scale * 105;
      if (w > 0) { doc.setFillColor(...energyColors[segment.key]); doc.rect(x, y, w, 9, "F"); x += w; }
    }
    doc.setFont("helvetica", "bold");
    text(number(bar.value), 196, y + 6, { align: "right" });
  });
  const price = Number(project.assumptions?.energyPrice);
  const hasPrice = project.assumptions?.energyPrice !== null && project.assumptions?.energyPrice !== undefined && project.assumptions?.energyPrice !== "" && Number.isFinite(price) && price >= 0;
  const currency = project.project?.currency || "EUR";
  const money = (v) => new Intl.NumberFormat({ it: "it-IT", en: "en-GB", es: "es-ES", da: "da-DK" }[lang] || "en-GB",
    { style: "currency", currency, maximumFractionDigits: 0 }).format(v).replace(/\\u00a0|\\u202f/g, " ");
  // Use the physical stages, not separately compounded percentages; currency is
  // the year-one configured energy tariff, not an additional customer benefit.
  const rows = m.rows.map(row => [
    l[row.key], number(row.value),
    (row.saving || row.share) && m.baseline > 0 ? number(m.percent(row.value), 1) + "%" : "-",
    row.saving && hasPrice ? money(row.value * price) : "-",
  ]);
  table(doc, {
    startY: 87, theme: "grid", margin: { left: 14, right: 14, bottom: 18 },
    head: [[l.component, l.unit, l.share, l.value]], body: rows,
    headStyles: { fillColor: teal }, styles: { font: "helvetica", fontSize: 8, cellPadding: 1.8 },
    columnStyles: { 0: { cellWidth: 82, halign: "left" }, 1: { halign: "right" }, 2: { halign: "right" }, 3: { halign: "right" } },
    didParseCell(data) {
      alignedTable({ 0: "left", 1: "right", 2: "right", 3: "right" }).didParseCell(data);
      if (data.section !== "body") return;
      const row = m.rows[data.row.index];
      if (["baseline", "residual", "gridResidual", "total", "gridTotal"].includes(row.key)) data.cell.styles.fontStyle = "bold";
      const colorKey = row.key === "gridResidual" ? "residual" : row.key;
      if (data.column.index === 0 && energyColors[colorKey] && !row.total) {
        data.cell.styles.cellPadding = { left: 6, right: 1.8, top: 1.8, bottom: 1.8 };
      }
    },
    didDrawCell(data) {
      if (data.section !== "body" || data.column.index !== 0) return;
      const row = m.rows[data.row.index];
      const colorKey = row.key === "gridResidual" ? "residual" : row.key;
      if (!energyColors[colorKey] || row.total) return;
      doc.setFillColor(...energyColors[colorKey]);
      doc.rect(data.cell.x + 1.8, data.cell.y + (data.cell.height - 2.5) / 2, 2.5, 2.5, "F");
    },
  });
  const notes = [l.note, ...(m.hybrid > 0 ? [l.hybridNote] : []),
    ...(!m.reconciled ? [l.mismatch] : []), ...(m.negative ? [l.increase] : []),
    ...(m.baseline <= 0 ? [l.noBaseline] : []), l.rounding];
  let y = doc.lastAutoTable.finalY + 6;
  doc.setFont("helvetica", "normal"); doc.setFontSize(7.5); doc.setTextColor(...muted);
  for (const note of notes) {
    const lines = doc.splitTextToSize(pdfSafeText(note), 182);
    if (y + lines.length * 3.5 > 274) { doc.addPage(); y = 20; }
    doc.text(lines, 14, y);
    y += lines.length * 3.5 + 2;
  }
}
