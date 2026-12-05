import { jsPDF } from "jspdf";
import autoTableModule from "jspdf-autotable";
import { investorReportModel } from "./investorReportModel.js";
import { investorT } from "./investorReportCopy.js";
const autoTable = typeof autoTableModule === "function" ? autoTableModule : autoTableModule.default;

export function createInvestorPdf(project, result) {
  const model = investorReportModel(project, result);
  const t = investorT(model.language);
  const locale = { da: "da-DK", it: "it-IT", en: "en-GB", es: "es-ES" }[model.language];
  const money = value => new Intl.NumberFormat(locale, { style: "currency", currency: model.currency }).format(value).replace(/\u00a0/g, " ");
  const pct = value => `${new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(value)}%`;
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
  autoTable(doc, { startY: y, theme: "striped", styles: { fontSize: 9, cellPadding: 2.4 }, body: [
    [t.capital, money(model.capex)], [t.upfront, money(model.upfront)], [t.principal, money(model.principal)],
    [t.term, `${model.months} ${t.months}`], [t.nominal, pct(model.nominalRate)], [t.effective, pct(model.effectiveRate)],
    [t.monthly, money(model.monthlyPayment)], [t.receipts, money(model.totalReceipts)], [t.interest, money(model.grossInterest)],
  ] });
  y = doc.lastAutoTable.finalY + 9;
  doc.setFontSize(9);
  for (const paragraph of [t.basis, t.exclusions, t.risk]) {
    const lines = doc.splitTextToSize(paragraph, 180);
    if (y + lines.length * 4 > 275) { doc.addPage(); y = 20; }
    doc.text(lines, 14, y); y += lines.length * 4 + 5;
  }
  doc.addPage(); doc.setFontSize(13); doc.text(t.title, 14, 20);
  autoTable(doc, { startY: 28, head: [[t.year, t.opening, t.payment, t.annualInterest, t.repayment, t.closing]],
    body: model.annual.map(row => [row.year, money(row.opening), money(row.receipts), money(row.interest), money(row.principal), money(row.closing)]),
    styles: { fontSize: 8, cellPadding: 2.5 }, headStyles: { fillColor: [22, 61, 96] }, columnStyles: { 0: { halign: "center" } },
  });
  y = doc.lastAutoTable.finalY + 12;
  const source = [...doc.splitTextToSize(t.rounding, 180), `${t.source}: ${date(model.sourceUpdatedAt)}`, `${t.generated}: ${date(model.generatedAt)}`, `${model.businessCase} | ${model.currency}`];
  if (y + source.length * 5 > 275) { doc.addPage(); y = 20; }
  doc.setFontSize(9); doc.text(source, 14, y);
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
