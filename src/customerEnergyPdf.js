import { formatNumber, formatMoney } from "./i18n.js";
import autoTable from "jspdf-autotable";
import { energyBreakdown, energyLabels, energyColors, energyChartPresentation, energySegmentTextColor } from "./customerEnergyBreakdown.js";
import { alignedTable, pdfSafeText } from "./reportPresentation.js";

export function energySummaryText(result, lang) {
  const m = energyBreakdown(result), l = energyLabels(lang);
  if (!m.available) return "";
  const number = (v) => formatNumber(v, lang, 0);
  return [l.currentShort + ": " + number(m.baseline) + " " + l.unit, (m.hybrid > 0 ? l.gridResidual : l.finalShort) + ": " + number(m.final) + " " + l.unit,
    (m.hybrid > 0 ? l.gridTotal : l.savedShort) + ": " + number(m.total) + " " + l.unit].join(" | ");
}

export function appendCustomerEnergyPage(doc, project, result) {
  const lang = project.language || "en", l = energyLabels(lang), m = energyBreakdown(result);
  const teal = [15, 118, 110], navy = [15, 23, 42], muted = [71, 85, 105];
  const number = (v, digits = 0) => formatNumber(v, lang, digits);
  const text = (value, x, y, options = {}) => doc.text(pdfSafeText(value), x, y, options);
  const table = typeof autoTable === "function" ? autoTable : autoTable.default;
  doc.addPage();
  doc.setFont("helvetica", "bold"); doc.setFontSize(14); doc.setTextColor(...teal);
  text(l.title, 14, 20);
  doc.setFont("helvetica", "normal"); doc.setFontSize(8.5); doc.setTextColor(...muted);
  text(l.subtitle + " | " + l.unit, 14, 28, { maxWidth: 182 });
  if (!m.available) { text(l.unavailable, 14, 40); return; }

  const { bars, scale, legend, kpis, label: segmentLabel, legendTitle } = energyChartPresentation(m, lang);
  const kpiW = 45.5;
  kpis.forEach((kpi, i) => {
    const x = 14 + i * kpiW;
    doc.setFillColor(248,250,252); doc.rect(x, 34, kpiW - 1.5, 15, "F");
    doc.setFont("helvetica", "normal"); doc.setFontSize(7); doc.setTextColor(...muted);
    text(kpi.label, x+2, 38, {maxWidth:kpiW-5});
    doc.setFont("helvetica", "bold"); doc.setFontSize(8.5); doc.setTextColor(...navy);
    text(kpi.value == null ? "-" : kpi.percentage ? number(kpi.value,1)+"%" : number(kpi.value)+" "+l.unit, x+2, 46, {maxWidth:kpiW-5});
  });
  const startY = 54, pitch = 14;
  bars.forEach((bar, i) => {
    const y = startY + i * pitch;
    doc.setFont("helvetica", "normal"); doc.setFontSize(7); doc.setTextColor(...navy);
    text(bar.label, 14, y + 3, { maxWidth: 49 });
    let x = 65;
    for (const segment of bar.segments) {
      const w = Math.max(0, segment.value) / scale * 105;
      if (w <= 0) continue;
      doc.setFillColor(...energyColors[segment.key]); doc.rect(x, y, w, 9, "F");
      doc.setFont("helvetica", "bold"); doc.setFontSize(6.6);
      doc.setTextColor(...energySegmentTextColor(segment.key));
      const name = segmentLabel(segment.key);
      const pct = m.percent(segment.value);
      const full = name + (segment.key !== "baseline" && segment.key !== "existing" && pct != null ? " "+number(pct,1)+"%" : "");
      const caption = doc.getTextWidth(pdfSafeText(full)) <= w-2 ? full : name;
      if (doc.getTextWidth(pdfSafeText(caption)) <= w-2) text(caption, x+w/2, y+5.7, {align:"center"});
      x += w;
    }
    doc.setTextColor(...navy); doc.setFont("helvetica", "bold"); doc.setFontSize(7.5);
    text(number(bar.value), 196, y + 6, { align: "right" });
  });
  let tableY = startY + bars.length * pitch;
  if (legend.length) {
    doc.setFont("helvetica","bold"); doc.setFontSize(7.5); doc.setTextColor(...navy);
    text(legendTitle,14,tableY+2);
    doc.setFont("helvetica","normal"); doc.setFontSize(7);
    let legendY = tableY+7;
    for(let i=0;i<legend.length;i+=2){
      let rowLines=1;
      for(let j=0;j<2 && i+j<legend.length;j++){
        const item=legend[i+j], x=14+j*92;
        doc.setFillColor(...energyColors[item.key]); doc.rect(x,legendY-2.5,3,3,"F");
        const caption=item.label+": "+number(item.value)+" "+l.unit+(item.percent==null?"":" | "+number(item.percent,1)+"%");
        const lines=doc.splitTextToSize(pdfSafeText(caption),85);
        doc.text(lines,x+4.5,legendY);
        rowLines=Math.max(rowLines,lines.length);
      }
      legendY+=rowLines*3+2;
    }
    tableY=legendY+1;
  }
  const price = Number(project.assumptions?.energyPrice);
  const hasPrice = project.assumptions?.energyPrice !== null && project.assumptions?.energyPrice !== undefined && project.assumptions?.energyPrice !== "" && Number.isFinite(price) && price >= 0;
  const currency = project.project?.currency || "EUR";
  const money = (v) => formatMoney(v, lang, currency, 0).replace(/\u00a0|\u202f/g, " ");
  // Use the physical stages, not separately compounded percentages; currency is
  // the year-one configured energy tariff, not an additional customer benefit.
  const rows = m.rows.map(row => [
    l[row.key], number(row.value),
    (row.saving || row.share) && m.baseline > 0 ? number(m.percent(row.value), 1) + "%" : "-",
    row.saving && hasPrice ? money(row.value * price) : "-",
  ]);
  table(doc, {
    startY: tableY, theme: "grid", margin: { left: 14, right: 14, bottom: 18 },
    head: [[l.component, l.unit, l.share, l.value]], body: rows,
    headStyles: { fillColor: teal }, styles: { font: "helvetica", fontSize: 7.5, cellPadding: 1.35 },
    columnStyles: { 0: { cellWidth: 82, halign: "left" }, 1: { halign: "right" }, 2: { halign: "right" }, 3: { halign: "right" } },
    didParseCell(data) {
      alignedTable({ 0: "left", 1: "right", 2: "right", 3: "right" }).didParseCell(data);
      if (data.section !== "body") return;
      const row = m.rows[data.row.index];
      if (["baseline", "residual", "gridResidual", "total", "gridTotal"].includes(row.key)) data.cell.styles.fontStyle = "bold";
      const colorKey = row.key === "gridResidual" ? "residual" : row.key;
      if (data.column.index === 0 && energyColors[colorKey] && colorKey !== "nominal" && !row.total) {
        data.cell.styles.cellPadding = { left: 6, right: 1.35, top: 1.35, bottom: 1.35 };
      }
    },
    didDrawCell(data) {
      if (data.section !== "body" || data.column.index !== 0) return;
      const row = m.rows[data.row.index];
      const colorKey = row.key === "gridResidual" ? "residual" : row.key;
      if (!energyColors[colorKey] || colorKey === "nominal" || row.total) return;
      doc.setFillColor(...energyColors[colorKey]);
      doc.rect(data.cell.x + 1.8, data.cell.y + (data.cell.height - 2.5) / 2, 2.5, 2.5, "F");
    },
  });
  const notes = [m.retainedFixedDimmingSavingKwh > 0 ? l.retainedNote : l.note, ...(m.hybrid > 0 ? [l.hybridNote] : []),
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
