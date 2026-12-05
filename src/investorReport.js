import { jsPDF } from "jspdf";
import autoTableModule from "jspdf-autotable";
import { investorReportModel } from "./investorReportModel.js";
import { investorT } from "./investorReportCopy.js";
import { drawInvestorPaymentCharts } from "./investorPaymentPdf.js";
const autoTable = typeof autoTableModule === "function" ? autoTableModule : autoTableModule.default;

export function createInvestorPdf(project, result) {
  const model = investorReportModel(project, result);
  const t = investorT(model.language);
  const locale = { da: "da-DK", it: "it-IT", en: "en-GB", es: "es-ES" }[model.language];
  const money = value => new Intl.NumberFormat(locale, { style: "currency", currency: model.currency }).format(value).replace(/\u00a0/g, " ");
  const pct = value => `${new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(value)}%`;
  const multiple = value => `${new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)}x`;
  const number = value => new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(value);
  const date = value => value && Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleString(locale) : "-";
  const doc = new jsPDF();
  doc.setProperties({ title: `${t.title} - ${model.businessCase}`, author: "VIMALUX", subject: t.preliminary });
  doc.setFillColor(22, 61, 96); doc.rect(0, 0, 210, 33, "F");
  doc.setTextColor(255); doc.setFontSize(18); doc.text("VIMALUX", 14, 14);
  doc.setFontSize(12); doc.text(t.title, 14, 25);
  doc.setTextColor(22, 61, 96); doc.setFontSize(10);
  let y = 43;
  for (const text of [t.preliminary, model.projectName, `${model.customer} | ${model.country} | ${model.businessCase} | ${model.currency}`]) {
    const lines = doc.splitTextToSize(text, 180); doc.text(lines, 14, y); y += lines.length * 5 + 2;
  }
  const kpis = [[t.principal, money(model.principal)], [t.irr, pct(model.grossIrr)], [t.profit, money(model.grossInterest)],
    [t.roi, pct(model.grossRoi)], [t.moic, multiple(model.moic)], [t.term, `${model.months} ${t.months}`]];
  kpis.forEach(([label, value], index) => {
    const x = 14 + (index % 3) * 62, top = y + Math.floor(index / 3) * 31;
    doc.setFillColor(239, 247, 248); doc.roundedRect(x, top, 58, 28, 2, 2, "F");
    doc.setFontSize(8); doc.text(doc.splitTextToSize(label, 53), x + 3, top + 6);
    doc.setFontSize(13); doc.text(value, x + 3, top + 22);
  });
  y += 65;
  autoTable(doc, { startY: y, theme: "striped", styles: { fontSize: 9, cellPadding: 2.4 }, body: [
    [t.capital, money(model.capex)], [t.upfront, money(model.upfront)], [t.nominal, pct(model.nominalRate)],
    [t.monthly, money(model.monthlyPayment)], [t.receipts, money(model.totalReceipts)],
    ...(model.monthlyService !== null ? [[t.customerMonthly, money(model.monthlyPayment + model.monthlyService)], [t.serviceMonthly, money(model.monthlyService)]] : []),
  ] });
  y = doc.lastAutoTable.finalY + 9;
  doc.setFontSize(9);
  for (const paragraph of [t.roiHint, t.scope, t.risk]) {
    const lines = doc.splitTextToSize(paragraph, 180);
    if (y + lines.length * 4 > 275) { doc.addPage(); y = 20; }
    doc.text(lines, 14, y); y += lines.length * 4 + 5;
  }
  doc.addPage(); doc.setFontSize(12); doc.text(t.monthlySchedule, 14, 20);
  autoTable(doc, { startY: 28, head: [[t.month, t.payment, t.monthlyInterest, t.repayment, t.closing]],
    body: model.monthly.slice(0, 12).map(row => [row.month, money(row.receipt), money(row.interest), money(row.principal), money(row.closing)]),
    styles: { fontSize: 8, cellPadding: 2 }, headStyles: { fillColor: [22, 61, 96] },
  });
  y = doc.lastAutoTable.finalY + 10;
  doc.setFontSize(11); doc.text(t.annualSummary, 14, y);
  autoTable(doc, { startY: y + 6, head: [[t.year, t.opening, t.payment, t.annualInterest, t.repayment, t.closing]],
    body: model.annual.map(row => [row.year, money(row.opening), money(row.receipts), money(row.interest), money(row.principal), money(row.closing)]),
    styles: { fontSize: 8, cellPadding: 2.5 }, headStyles: { fillColor: [22, 61, 96] }, columnStyles: { 0: { halign: "center" } },
  });
  y = doc.lastAutoTable.finalY + 12;
  const source = [...doc.splitTextToSize(t.rounding, 180), `${t.source}: ${date(model.sourceUpdatedAt)}`, `${t.generated}: ${date(model.generatedAt)}`, `${model.businessCase} | ${model.currency}`];
  if (y + source.length * 5 > 275) { doc.addPage(); y = 20; }
  doc.setFontSize(9); doc.text(source, 14, y);
  doc.addPage(); doc.setFontSize(13); doc.text(t.sensitivity, 14, 20);
  drawInvestorPaymentCharts(doc, model, t, number);
  autoTable(doc, { startY: 197, head: [[t.scenario, t.irr, t.profit, t.moic]],
    body: model.scenarios.map(row => [t[row.key], pct(row.grossIrr), money(row.grossProfit), multiple(row.moic)]),
    styles: { fontSize: 7.5, cellPadding: 2 }, headStyles: { fillColor: [22, 61, 96] },
  });
  y = doc.lastAutoTable.finalY + 9; doc.setFontSize(9);
  const paragraph = text => {
    const lines = doc.splitTextToSize(text, 180);
    if (y + lines.length * 4 > 275) { doc.addPage(); y = 20; }
    doc.text(lines, 14, y); y += lines.length * 4 + 6;
  };
  paragraph(t.delayHint);
  for (let page = 1; page <= doc.getNumberOfPages(); page++) {
    doc.setPage(page); doc.setFontSize(8); doc.setTextColor(100);
    doc.text(`VIMALUX | ${model.businessCase} | ${page}/${doc.getNumberOfPages()}`, 14, 288);
  }
  return doc;
}
export function generateInvestorPdf(project, result) {
  const name = String(project.project?.businessCaseId || "project").replace(/[^a-zA-Z0-9_-]/g, "_");
  createInvestorPdf(project, result).save(`VIMALUX-investor-${name}-${project.language || "en"}.pdf`);
}
