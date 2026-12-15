import { customerCashMetrics, customerCashLabels, customerCashBasis } from "./customerCashPresentation.js";
import { appendCustomerEnergyPage, energySummaryText } from "./customerEnergyPdf.js";

import jsPDF from "jspdf";
import autoTableModule from "jspdf-autotable";
const autoTable = typeof autoTableModule === "function" ? autoTableModule : autoTableModule.default;
import { formatMoney, formatNumber, formatPercent, useT } from "./i18n.js";
import { aggregateReplacementRows } from "./reportSummary.js";
import { reportCommercialContext } from "./reportCommercial.js";
import { warrantyLabel } from "./warranty.js";
import { contractReportResult } from "./contractReportHorizon.js";
import { selectedPartnerEquipment } from "./partnerEquipment.js";
import { localizePdfReportText } from "./pdfReportCopy.js";
import { customerReportT } from "./customerReportCopy.js";

export function generateCustomerPdf(project, result, options = {}) {
  result = contractReportResult(result);
  const lang = project.language;
  const t = useT(lang);
  const it = lang === "it";
  const pdfT = (englishLabel) => localizePdfReportText(lang, englishLabel);
  const reportT = (key, ...args) => customerReportT(lang, key, ...args);
  const money = (value) => formatMoney(value, lang, project.project.currency);
  const money2 = (value) => formatMoney(value, lang, project.project.currency, 2);
  const percent = (value) => formatPercent(value, lang);
  const commercial = reportCommercialContext(project, result);
  const cashMetrics = customerCashMetrics(result);
  const cashLabels = customerCashLabels(lang);
  const { projectType, financed } = commercial;
  const Pdf = typeof jsPDF === "function" ? jsPDF : jsPDF.jsPDF;
  const doc = new Pdf({ unit: "mm", format: "a4" });
  const alignTableHeaders = (...alignments) => (data) => {
    if (data.section === "head") data.cell.styles.halign = alignments[data.column.index] || "left";
  };
  const section = (text, y) => {
    doc.setTextColor(15, 118, 110);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.text(text, 14, y);
    doc.setTextColor(15, 23, 42);
  };
  // Keep each heading with at least the first meaningful rows; use the
  // remaining space on a continuation page before starting a new page.
  const nextSection = (title, minimumTableHeight = 24) => {
    let y = doc.lastAutoTable.finalY + 9;
    if (y + 5 + minimumTableHeight > 277) {
      doc.addPage();
      y = 18;
    }
    section(title, y);
    return y + 5;
  };
  const flowText = (value, y, { size = 7.5, bold = false, color = [71,85,105], gap = 2 } = {}) => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(size);
    doc.setTextColor(...color);
    const lines = doc.splitTextToSize(value, 182);
    doc.text(lines, 14, y);
    return y + lines.length * doc.getLineHeight() / doc.internal.scaleFactor + gap;
  };
  const rows = (items) => items.filter((item) => item && item[1] !== "" && item[1] != null).map(([label, value]) => [label, String(value)]);
  const drawCustomerValueChart = () => {
    const chartRows = result.customerValueRows || [];
    const first = chartRows[0];
    if (!first) return;
    const postContract = result.serviceAgreementPeriod < result.analysisPeriod ? chartRows[result.serviceAgreementPeriod] : null;
    const parts = (row, fullSmart = false) => fullSmart
      ? [{ value: Math.max(0, row.currentOperatingCost - row.fullSmartBenefit), color: [79, 183, 185] }, { value: row.fullSmartOpex, color: [245, 158, 11] }, { value: row.investmentPayment, color: [148, 163, 184] }, { value: row.fullSmartNetBenefit, color: [22, 163, 74] }]
      : [{ value: row.futureOperatingCost, color: [79, 183, 185] }, { value: row.servicePayment, color: [245, 158, 11] }, { value: row.investmentPayment, color: [148, 163, 184] }, { value: row.customerSaving, color: [22, 163, 74] }];
    const financingChanges = result.financingPeriod < result.analysisPeriod && chartRows[result.financingPeriod - 1]?.investmentPayment !== chartRows[result.financingPeriod]?.investmentPayment;
    const phaseStarts = [...new Set([1, financingChanges ? result.financingPeriod + 1 : null, result.serviceAgreementPeriod + 1].filter((year) => year && year <= result.analysisPeriod))].sort((a, b) => a - b);
    const phases = phaseStarts.map((start, index) => ({ start, end: (phaseStarts[index + 1] || result.analysisPeriod + 1) - 1, row: chartRows[start - 1], smart: start <= result.serviceAgreementPeriod }));
    const top = 36, chartHeight = 68, currentX = 18, currentWidth = 30, timelineX = 58, timelineWidth = 134;
    section(reportT("chartTitle", result.analysisPeriod), 18);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    doc.text(pdfT(it ? "La larghezza di ogni fase corrisponde alla sua durata. La linea superiore rappresenta il costo annuo attuale." : "Each phase width reflects its duration. The upper line represents the current annual cost."), 18, 24);
    const drawStack = (row, bx, width) => {
      let bottom = top + chartHeight;
      const segment = (value, color) => {
        const h = Math.max(0, value) / Math.max(1, row.currentOperatingCost) * chartHeight;
        if (!h) return;
        bottom -= h;
        doc.setFillColor(...color); doc.rect(bx, bottom, width, h, "F");
        if (h >= 9 && width >= 28) {
          doc.setTextColor(255, 255, 255); doc.setFont("helvetica", "bold"); doc.setFontSize(6.5);
          doc.text(`${Math.round(value / row.currentOperatingCost * 100)}%`, bx + width / 2, bottom + h / 2 + 1, { align: "center" });
        }
      };
      parts(row).forEach((part) => segment(part.value, part.color));
    };
    doc.setFillColor(15, 111, 174); doc.rect(currentX, top, currentWidth, chartHeight, "F");
    doc.setTextColor(255, 255, 255); doc.setFont("helvetica", "bold"); doc.setFontSize(7.5); doc.text("100%", currentX + currentWidth / 2, top + chartHeight / 2, { align: "center" });
    doc.setFontSize(6); doc.text(money(first.currentOperatingCost), currentX + currentWidth / 2, top + chartHeight / 2 + 5, { align: "center" });
    doc.setDrawColor(100, 116, 139); doc.setLineDashPattern([2, 1], 0); doc.line(timelineX, top, timelineX + timelineWidth, top); doc.setLineDashPattern([], 0);
    doc.setTextColor(71, 85, 105); doc.setFont("helvetica", "bold"); doc.setFontSize(6); doc.text(`100% · ${money(first.currentOperatingCost)} / ${pdfT(it ? "anno" : "year")}`, timelineX + timelineWidth, top - 2, { align: "right" });
    let phaseX = timelineX;
    phases.forEach((phase) => {
      const duration = phase.end - phase.start + 1;
      const width = timelineWidth * duration / result.analysisPeriod;
      drawStack(phase.row, phaseX, width);
      doc.setDrawColor(255, 255, 255); doc.line(phaseX + width, top, phaseX + width, top + chartHeight);
      doc.setTextColor(15, 23, 42); doc.setFont("helvetica", "bold"); doc.setFontSize(6.5); doc.text(`${pdfT(it ? "Anni" : "Years")} ${phase.start}-${phase.end}`, phaseX + width / 2, top + chartHeight + 6, { align: "center" });
      doc.setFont("helvetica", "normal"); doc.setFontSize(5.5); doc.setTextColor(71, 85, 105);
      const phaseLabel = phase.row.investmentPayment > 0 ? (pdfT(it ? "Finanziamento + Smart" : "Financing + Smart")) : phase.smart ? (pdfT(it ? "Smart senza finanziamento" : "Smart without financing")) : (pdfT(it ? "Dopo il contratto Smart" : "After the Smart contract"));
      doc.text(phaseLabel, phaseX + width / 2, top + chartHeight + 11, { align: "center", maxWidth: width - 3 });
      doc.setFont("helvetica", "bold"); doc.setTextColor(15, 23, 42); doc.text(`${money(phase.row.customerSaving)} / ${pdfT(it ? "anno" : "year")}`, phaseX + width / 2, top + chartHeight + 17, { align: "center", maxWidth: width - 3 });
      phaseX += width;
    });
    doc.setFont("helvetica", "bold"); doc.setFontSize(7); doc.setTextColor(15, 23, 42); doc.text(pdfT(it ? "Situazione attuale" : "Current situation"), currentX + currentWidth / 2, top + chartHeight + 7, { align: "center" });
    const legend = [[pdfT(it ? "Costo operativo post-upgrade" : "Post-upgrade operating cost"), [79, 183, 185]], [pdfT(it ? "OPEX servizi" : "Service OPEX"), [245, 158, 11]], [pdfT(it ? "Pagamento contratto / investimento" : "Contract / investment payment"), [148, 163, 184]], [pdfT(it ? "Risparmio netto cliente" : "Customer net saving"), [22, 163, 74]]];
    legend.forEach(([label, color], index) => {
      const lx = 18 + (index % 2) * 90, ly = 132 + Math.floor(index / 2) * 8;
      doc.setFillColor(...color); doc.rect(lx, ly - 3, 4, 4, "F");
      doc.setTextColor(71, 85, 105); doc.setFontSize(7.5); doc.text(label, lx + 6, ly);
    });
    if (result.cmsEnabled && postContract) {
      const boxY = 158;
      doc.setFillColor(236, 253, 245); doc.setDrawColor(167, 243, 208); doc.roundedRect(18, boxY, 174, 32, 2, 2, "FD");
      const comparison = [[reportT("withoutSmart", postContract.year, result.analysisPeriod), `${money(postContract.customerSaving)} / ${pdfT(it ? "anno" : "year")}`], [reportT("withSmart", postContract.year, result.analysisPeriod), `${money(postContract.fullSmartNetBenefit)} / ${pdfT(it ? "anno" : "year")}`], [pdfT(it ? "Beneficio aggiuntivo Smart" : "Additional Smart benefit"), `${money(postContract.fullSmartNetBenefit - postContract.customerSaving)} / ${pdfT(it ? "anno" : "year")}`]];
      comparison.forEach(([label, value], index) => { const cx = 24 + index * 56; doc.setTextColor(71, 85, 105); doc.setFont("helvetica", "normal"); doc.setFontSize(7); doc.text(label, cx, boxY + 8, { maxWidth: 50 }); doc.setTextColor(index === 2 && result.fullSmartIncrementalSavings < 0 ? 190 : 4, index === 2 && result.fullSmartIncrementalSavings < 0 ? 18 : 120, index === 2 && result.fullSmartIncrementalSavings < 0 ? 60 : 87); doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.text(value, cx, boxY + 20, { maxWidth: 50 }); });
      doc.setFont("helvetica", "normal"); doc.setTextColor(71, 85, 105); doc.setFontSize(6.5); doc.text(`${pdfT(it ? "Beneficio aggiuntivo totale" : "Total additional benefit")}: ${money(result.fullSmartIncrementalSavings)}. ${result.powerAidEnabled ? (pdfT(it ? "Adaptive Dimming incluso solo quando genera un risparmio incrementale." : "Adaptive Dimming included only when it generates incremental savings.")) : (pdfT(it ? "Adaptive Dimming non incluso nello scenario." : "Adaptive Dimming is not included in the scenario."))}`, 24, boxY + 27, { maxWidth: 160 });
    } else if (result.cmsEnabled) {
      doc.setFillColor(236, 253, 245); doc.setDrawColor(167, 243, 208); doc.roundedRect(42, 158, 126, 16, 2, 2, "FD"); doc.setTextColor(4, 120, 87); doc.setFont("helvetica", "bold"); doc.setFontSize(8.5); doc.text(reportT("fullPeriod", result.analysisPeriod, Boolean(result.powerAidEnabled)), 105, 168, { align: "center" });
    }
  };

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 210, 42, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.text("VIMALUX Intelligence", 14, 17);
  doc.setFontSize(14);
  doc.text(pdfT(it ? "Studio Preliminare di Fattibilità Economica" : "Preliminary Business Case"), 14, 28);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(`${project.project.businessCaseId}  |  ${project.customer.name || "-"}  |  ${project.project.date}`, 14, 36);
  doc.setTextColor(15, 23, 42);

  section(pdfT(it ? "Sintesi Esecutiva" : "Executive Summary"), 52);
  const paybackLabel = cashMetrics.cash ? cashLabels.payback : `${pdfT(it ? "Payback operativo (escl. finanziamento)" : "Operational payback (excl. financing)")} (${cashLabels.net})`;
  const roiLabel = cashMetrics.cash ? cashLabels.roi : `${pdfT(it ? "ROI operativo (escl. finanziamento)" : "Operational ROI (excl. financing)")} (${cashLabels.net})`;
  const cashDeal = result.dealType === "cash";
  const cashBreakEvenYear = cashMetrics.breakEvenYear;
  const cashBreakEvenValue = cashBreakEvenYear == null ? t("notAvailable") : `${pdfT(it ? "Anno" : "Year")} ${cashBreakEvenYear}`;
  const firstYearCashPositive = cashMetrics.positiveFirstYear;
  const customerInitialInvestment = cashMetrics.initialInvestment;
  const paymentLabel = result.dealType === "noleggio_operativo"
    ? (pdfT(it ? "Canone mensile cliente" : "Customer monthly canone"))
    : (pdfT(it ? "Pagamento mensile totale cliente" : "Total monthly customer payment"));
  const opexLabel = cashMetrics.allInclusive ? `${pdfT(it ? "OPEX mensile (incluso nel canone)" : "Monthly OPEX (included in payment)")} (${cashLabels.net})` : cashLabels.monthlyService;
  const executiveHead = cashDeal
    ? [t("preliminary"), pdfT(it ? "Investimento iniziale" : "Initial investment"), opexLabel, `${t("annualNet")}*`, roiLabel, paybackLabel, pdfT(it ? "Break-even cash cumulato" : "Cumulative cash break-even")]
    : [t("preliminary"), pdfT(it ? "CAPEX iniziale cliente" : "Customer upfront CAPEX"), paymentLabel, opexLabel, `${t("annualNet")}*`, pdfT(it ? "Cash flow positivo dal primo anno" : "Positive cash flow from year one"), t("npv")];
  const executiveBody = cashDeal
    ? [(result.customerCashDecisionStatus ?? result.customerDecisionStatus).replace("_", "-"), money(customerInitialInvestment), money2(cashMetrics.annualService / 12), money(cashMetrics.annualNet), percent(cashMetrics.roiPercent), cashMetrics.payback == null ? t("notAvailable") : `${formatNumber(cashMetrics.payback, lang, 1)} ${t("years")}`, cashBreakEvenValue]
    : [(result.customerCashDecisionStatus ?? result.customerDecisionStatus).replace("_", "-"), money(customerInitialInvestment), money2(cashMetrics.annualPayment / 12), money2(cashMetrics.annualService / 12), money(cashMetrics.annualNet), firstYearCashPositive ? (pdfT(it ? "Sì" : "Yes")) : (pdfT(it ? "No" : "No")), money(cashMetrics.npv)];
  autoTable(doc, {
    startY: 57,
    theme: "grid",
    head: [executiveHead],
    body: [executiveBody],
    headStyles: { fillColor: [15, 118, 110] },
    styles: { font: "helvetica", fontSize: 6.4, cellPadding: 1.6, valign: "middle" },
    columnStyles: { 0: { halign: "left" }, 1: { halign: "right" }, 2: { halign: "right" }, 3: { halign: "right" }, 4: { halign: "right" }, 5: { halign: "right" }, 6: { halign: "right" } },
    didParseCell: alignTableHeaders("left", "right", "right", "right", "right", "right", "right"),
  });
  let executiveY = doc.lastAutoTable.finalY + 7;
  executiveY = flowText(t(result.customerDecisionStatus), executiveY, {size:10,bold:true,color:[15,23,42],gap:2});
  executiveY = flowText(commercial.annualNetFootnote, executiveY);
  if (!cashDeal) {
    executiveY = flowText(`${pdfT(it ? "Metriche tecniche del progetto - indipendenti dal finanziamento" : "Technical project metrics - independent of financing")}: ${paybackLabel} ${result.payback == null ? t("notAvailable") : `${formatNumber(result.payback, lang, 1)} ${t("years")}`} · ${roiLabel} ${percent(result.roiPercent)}`, executiveY);
  }
  executiveY = flowText(`${t("energyReduction")}: ${percent(result.energyReductionPercent)}   |   ${pdfT(it ? "Riduzione CO2" : "CO2 reduction")}: ${formatNumber(result.co2ReductionKg / 1000, lang, 1)} t/${pdfT(it ? "anno" : "year")}`, executiveY);
  const energySummary = energySummaryText(result, lang);
  if (energySummary) executiveY = flowText(energySummary, executiveY, {color:[15,23,42]});
  executiveY = flowText(customerCashBasis(project, result), executiveY, {color:[15,23,42]});
  section(pdfT(it ? "Cliente e progetto" : "Customer and project"), executiveY + 4);
  autoTable(doc, {
    startY: executiveY + 9,
    margin: {top:14,bottom:18}, rowPageBreak:"avoid",
    theme: "plain",
    body: rows([[pdfT(it ? "Cliente" : "Customer"), project.customer.name], [pdfT(it ? "Provincia" : "Province"), project.customer.province], [pdfT(it ? "Regione" : "Region"), project.customer.region], [pdfT(it ? "Contatto" : "Contact"), project.customer.contact], ["Email", project.customer.email], [pdfT(it ? "Telefono" : "Telephone"), project.customer.telephone], [pdfT(it ? "Progetto" : "Project"), project.project.name], [pdfT(it ? "Consulente" : "Consultant"), project.project.consultant], [pdfT(it ? "Data" : "Date"), project.project.date], [pdfT(it ? "Garanzia apparecchi" : "Luminaire warranty"), warrantyLabel(project, lang)]]),
    columnStyles: { 0: { fontStyle: "bold", cellWidth: 48 } },
    styles: { font: "helvetica", fontSize: 9, cellPadding: 1.4, halign: "left" },
  });

  const assumptionsY = nextSection(pdfT(it ? "Assunzioni principali" : "Key assumptions"));
  const technology = [...new Set(project.groups.map((group) => group.technology))].join(", ");
  const averageExistingWattage = result.totalQuantity ? result.groupRows.reduce((sum, group) => sum + group.quantity * Number(group.existingWattage || 0), 0) / result.totalQuantity : 0;
  const proposedProducts = [...new Set(result.groupRows.filter((group) => group.upgradeSelected).map((group) => group.product?.name).filter(Boolean))].join(", ");
  const proposedWattages = [...new Set(result.groupRows.filter((group) => group.upgradeSelected).map((group) => Number(group.product?.wattage || 0)).filter(Boolean))].sort((a, b) => a - b).map((value) => `${formatNumber(value, lang)} W`).join(", ");
  autoTable(doc, {
    startY: assumptionsY,
    margin: {top:14,bottom:18}, rowPageBreak:"avoid",
    theme: "striped",
    body: rows([
      [pdfT(it ? "Numero apparecchi" : "Number of luminaires"), formatNumber(result.totalQuantity, lang)],
      [pdfT(it ? "Apparecchi selezionati per upgrade" : "Luminaires selected for upgrade"), formatNumber(result.upgradedQuantity, lang)],
      [pdfT(it ? "Apparecchi non sostituiti" : "Luminaires not upgraded"), formatNumber(result.notUpgradedQuantity, lang)],
      [pdfT(it ? "Tecnologia esistente" : "Existing technology"), technology],
      [pdfT(it ? "Potenza media esistente" : "Average existing wattage"), `${formatNumber(averageExistingWattage, lang, 1)} W`],
      [pdfT(it ? "Prodotto LED proposto" : "Proposed LED product"), proposedProducts],
      [pdfT(it ? "Potenza LED proposta" : "Proposed LED wattage"), proposedWattages],
      [pdfT(it ? "Ore operative" : "Operating hours"), formatNumber(project.assumptions.operatingHours, lang)],
      [pdfT(it ? "Prezzo energia" : "Energy price"), `${formatMoney(project.assumptions.energyPrice, lang, project.project.currency, 2)}/kWh`],
      [pdfT(it ? "Profilo dimmer esistente" : "Existing dimming profile"), [...new Set(result.groupRows.map((g) => g.existingDimmingProfile === "fixed" ? `${pdfT("Fixed")} ${formatNumber(g.dimmingPercent, lang, 1)}%${g.existingDimmingNote ? ` (${g.existingDimmingNote})` : ""}` : pdfT("None")))].join(", ")],
      financed ? [pdfT(it ? "Periodo di finanziamento" : "Financing Period"), `${result.financingPeriod} ${t("years")}`] : null,
      [pdfT(it ? "Periodo accordo servizi" : "Service Agreement Period"), `${result.serviceAgreementPeriod} ${t("years")}`],
      [pdfT(it ? "Tipo di progetto" : "Project type"), projectType],
      financed ? [pdfT(it ? "Tasso di interesse" : "Interest rate"), percent(project.assumptions.interestRate)] : null,
      financed ? [pdfT(it ? "Anticipo cliente" : "Customer upfront payment"), money(project.assumptions.upfrontPayment)] : null,
      [pdfT(it ? "Aumento prezzo energia" : "Energy escalation"), percent(project.assumptions.energyEscalation)],
      [pdfT(it ? "Pagamenti al fornitore" : "Supplier payments"), pdfT(it ? "Rate e canoni fissi nei rispettivi periodi contrattuali" : "Instalments and service fees fixed within their respective contractual terms")],
      [pdfT(it ? "Tasso di attualizzazione" : "Discount rate"), percent(project.assumptions.discountRate)],
      [pdfT(it ? "Periodo di analisi" : "Analysis period"), `${project.assumptions.analysisPeriod} ${t("years")}`],
      ["Smart Lighting", result.smartEnabled ? t("yes") : t("no")],
      [pdfT(it ? "Quantità LCU calcolata" : "Calculated LCU quantity"), result.lcuQuantity],
      ["CMS", result.cmsEnabled ? t("yes") : t("no")],
      ["Adaptive Dimming", result.powerAidEnabled ? t("yes") : t("no")],
      ["CLO", percent(result.smartEnabled ? project.assumptions.cloPercent : 0)],
      result.powerAidEnabled ? [pdfT(it ? "Riduzione Adaptive Dimming" : "Adaptive Dimming reduction"), percent(project.assumptions.powerAidPercent)] : null,
    ]),
    styles: { font: "helvetica", fontSize: 7.3, cellPadding: 1.05 },
    columnStyles: { 0: { halign: "left", cellWidth: 98 }, 1: { halign: "left" } },
  });

  const solutionY = nextSection(pdfT(it ? "Soluzione proposta" : "Proposed solution summary"), 32);
  const replacementRows = aggregateReplacementRows(result.groupRows.filter((group) => group.upgradeSelected));
  autoTable(doc, {
    startY: solutionY,
    margin: {top:14,bottom:18}, rowPageBreak:"avoid",
    head: [[pdfT(it ? "Tecnologia esistente" : "Existing technology"), pdfT(it ? "Potenza esistente" : "Existing wattage"), pdfT(it ? "Quantità" : "Quantity"), pdfT(it ? "Nuovo prodotto LED" : "New LED product"), pdfT(it ? "Potenza impostata" : "Configured wattage")]],
    body: replacementRows.map((row) => [row.technology, `${formatNumber(row.existingWattage, lang)} W`, formatNumber(row.quantity, lang), row.productName, `${formatNumber(row.configuredLedWattage, lang)} W`]),
    headStyles: { fillColor: [15, 118, 110] },
    styles: { font: "helvetica", fontSize: 8, valign: "middle" },
    columnStyles: { 0: { halign: "left" }, 1: { halign: "right" }, 2: { halign: "right" }, 3: { halign: "left" }, 4: { halign: "right" } },
    didParseCell: alignTableHeaders("left", "right", "right", "left", "right"),
  });

  if (result.smartEnabled) {
    const partnerHardwareRows = selectedPartnerEquipment(project).map(({ product, quantity }) => [
      product.supplier || product.brand || (pdfT(it ? "Partner" : "Partner")),
      quantity,
      [product.name || product.id, product.supplierSku || product.sku].filter(Boolean).join(" · "),
    ]);
    const hardwareY = nextSection(pdfT(it ? "Hardware Smart Lighting" : "Smart Lighting hardware"), 20);
    autoTable(doc, {
      startY: hardwareY,
      margin: {top:14,bottom:18}, rowPageBreak:"avoid",
      head: [[pdfT(it ? "Componente" : "Component"), pdfT(it ? "Quantità" : "Quantity"), pdfT(it ? "Prodotto" : "Product")]],
      body: [["LCU", result.lcuQuantity, result.hardware.lcu.name || "-"], [pdfT("Gateway"), result.hardware.gatewayQty, result.hardware.gateway.name || "-"], [pdfT("Antenna"), result.hardware.antennaQty, result.hardware.antenna.name || "-"], [pdfT(it ? "Contatore" : "Energy meter"), result.hardware.meterQty, result.hardware.meter.name || "-"], ...partnerHardwareRows].filter(([, quantity]) => quantity > 0).map(([component, quantity, product]) => [component, formatNumber(quantity, lang), product]),
      headStyles: { fillColor: [15, 118, 110] },
      styles: { font: "helvetica", fontSize: 8, valign: "middle" },
      columnStyles: { 0: { halign: "left" }, 1: { halign: "right", cellWidth: 32 }, 2: { halign: "left" } },
      didParseCell: alignTableHeaders("left", "right", "left"),
    });
  }

  const resultsY = nextSection(pdfT(it ? "Risultato energetico ed economico" : "Energy and economic result"), 24);
  autoTable(doc, {
    startY: resultsY,
    margin: {top:14,bottom:18}, rowPageBreak:"avoid",
    theme: "striped",
    body: rows([[pdfT(it ? "Consumo nominale di sistema" : "Nominal system consumption"), `${formatNumber(result.nominalSystemKwh, lang)} kWh`], [pdfT(it ? "Riduzione dimmer esistente" : "Existing fixed dimming reduction"), `${formatNumber(result.existingDimmingSavingKwh, lang)} kWh`], [pdfT(it ? "Baseline intera installazione" : "Whole-installation baseline"), `${formatNumber(result.baselineKwh, lang)} kWh`], [pdfT(it ? "Baseline apparecchi selezionati" : "Selected-luminaire baseline"), `${formatNumber(result.upgradedBaselineKwh, lang)} kWh`], [pdfT(it ? "Consumo apparecchi non sostituiti" : "Non-upgraded consumption"), `${formatNumber(result.notUpgradedBaselineKwh, lang)} kWh`], [pdfT(it ? "Consumo LED / installazione post-upgrade" : "LED / post-upgrade installation consumption"), `${formatNumber(result.ledKwh, lang)} kWh`], [t("ledSaving"), `${formatNumber(result.ledSavingKwh, lang)} kWh`], [t("cloSaving"), `${formatNumber(result.cloSavingKwh, lang)} kWh`], [pdfT(it ? "Consumo dopo CLO" : "Consumption after CLO"), `${formatNumber(result.afterCloKwh, lang)} kWh`], [t("powerSaving"), `${formatNumber(result.powerAidSavingKwh, lang)} kWh`], [pdfT(it ? "Consumo finale apparecchi aggiornati" : "Upgraded-luminaire final consumption"), `${formatNumber(result.upgradedFinalKwh, lang)} kWh`], [pdfT(it ? "Consumo finale intera installazione" : "Whole-installation final consumption"), `${formatNumber(result.finalKwh, lang)} kWh`], [pdfT(it ? "Riduzione apparecchi aggiornati" : "Upgraded-luminaire reduction"), percent(result.upgradedEnergyReductionPercent)], [pdfT(it ? "Riduzione intera installazione" : "Whole-installation reduction"), percent(result.energyReductionPercent)], [pdfT(it ? "Riduzione CO2" : "CO2 reduction"), `${formatNumber(result.co2ReductionKg / 1000, lang, 1)} ${pdfT(it ? "t/anno" : "t/year")}`], [t("maintenanceSaving"), money(result.maintenanceSaving)], [cashMetrics.allInclusive ? cashLabels.includedService : cashLabels.annualService, money2(cashMetrics.annualService)], [t("npv"), money(cashMetrics.npv)], [`${t("lifecycle")} - ${result.analysisPeriod} ${t("years")}`, money(cashMetrics.lifecycle)]]),
    styles: { font: "helvetica", fontSize: 7.2, cellPadding: 0.7 },
    columnStyles: { 0: { halign: "left" }, 1: { halign: "right" } },
  });

  // The calculation result also contains virtual rows generated from selected
  // partner equipment. Use it as the report source so visible line items always
  // reconcile to the CAPEX/OPEX totals used by the economic analysis.
  const additionalCostRows = (type, formatter) => (result.additionalCosts?.rows || project.additionalCosts || [])
    .filter((item) => item?.costType === type && Number(item.quantity || 0) * Number(item.unitSalesPrice || 0) > 0)
    .map((item) => {
      const quantity = Number(item.quantity || 0);
      const unitPrice = Number(item.unitSalesPrice || 0);
      const label = item.description?.trim() || (pdfT(it ? "Costo aggiuntivo" : "Additional cost"));
      const details = `${formatNumber(quantity, lang)} ${item.unit || ""} × ${money2(unitPrice)}`.trim();
      return [`${label} · ${details}`, formatter(quantity * unitPrice)];
    });
  const additionalCapexRows = additionalCostRows("capex", money);
  const additionalAnnualOpexRows = additionalCostRows("opex_annual", money2);

  const capexTitle = `${pdfT(it ? "Dettaglio CAPEX e OPEX" : "CAPEX and OPEX breakdown")} - ${cashLabels.vatImpact || cashLabels.recoverable}`;
  const capexY = nextSection(capexTitle, 30);
  autoTable(doc, {
    startY: capexY,
    margin: { top:14, bottom: 18 }, rowPageBreak:"avoid",
    head: [[pdfT(it ? "Voce" : "Item"), pdfT(it ? "Importo" : "Amount")]],
    body: rows([
      [pdfT(it ? "Apparecchi LED" : "LED luminaires"), money(result.ledCapex)],
      ["LCU", money(result.smartHardwareCapex)],
      [pdfT(it ? "Implementazione" : "Implementation"), money(result.implementationCapex)],
      [pdfT("Gateway"), money(result.gatewayCapex)],
      [pdfT(it ? "Antenne" : "Antennas"), money(result.antennaCapex)],
      [pdfT(it ? "Contatori" : "Meters"), money(result.meterCapex)],
      [pdfT(it ? "Trasporto" : "Freight"), money(result.freight)],
      ...additionalCapexRows,
      [t("capex"), money(result.totalCapex)],
      ["CMS", money2(result.cmsOpex)],
      [pdfT("Gateway OPEX"), money2(result.gatewayOpex)],
      [pdfT("Adaptive Dimming fee"), money2(result.powerAidFee)],
      ...additionalAnnualOpexRows,
      [t("annualOpex"), money2(result.totalAnnualOpex)],
      ...(cashDeal ? [[cashLabels.capexVat, money(result.vatSummary?.unrecoverableCapexVat)], [cashLabels.effectiveCapex, money(cashMetrics.initialInvestment)]] : []),
      ...(!cashMetrics.allInclusive ? [[cashLabels.annualService, money2(cashMetrics.annualService)]] : []),
    ]),
    headStyles: { fillColor: [15, 118, 110] },
    styles: { font: "helvetica", fontSize: 6.6, cellPadding: 0.55 },
    columnStyles: { 0: { halign: "left" }, 1: { halign: "right", cellWidth: 46 } },
    didParseCell: alignTableHeaders("left", "right"),
  });

  appendCustomerEnergyPage(doc, project, result);

  doc.addPage();
  drawCustomerValueChart();

  doc.addPage();
  section(pdfT(it ? "Flusso di cassa cliente" : "Customer cash flow"), 18);
  doc.setFont("helvetica", "normal"); doc.setFontSize(7.5);
  const cashBasisLines = doc.splitTextToSize(customerCashBasis(project, result), 182);
  doc.text(cashBasisLines, 14, 24);
  autoTable(doc, {
    startY: 27 + cashBasisLines.length * 3.5,
    margin: { bottom: 18 },
    showHead: "everyPage",
    rowPageBreak: "avoid",
    head: [[pdfT(it ? "Anno" : "Year"), pdfT(it ? "Beneficio lordo" : "Gross benefit"), "OPEX", pdfT(it ? "Pagamento" : "Payment"), pdfT(it ? "Flusso netto" : "Net cash flow"), pdfT(it ? "Cumulato" : "Cumulative")]],
    body: [[0, money(0), money2(0), money(cashMetrics.initialInvestment), money(-cashMetrics.initialInvestment), money(-cashMetrics.initialInvestment)], ...(result.customerCashFlowRows || result.cashFlowRows).map((row) => [row.year, money(row.customerGrossBenefit ?? row.grossBenefit), commercial.opexIncludedInPayment ? commercial.includedLabel : money2(row.customerGrossServiceOpex ?? row.opex), money2(row.customerGrossPayment ?? row.payment), money(row.customerNetCashFlow ?? row.netCashFlow), money(row.customerCumulative ?? row.cumulative)])],
    headStyles: { fillColor: [15, 118, 110] },
    styles: { font: "helvetica", fontSize: 7.3, cellPadding: 1.5, valign: "middle" },
    columnStyles: { 0: { halign: "center" }, 1: { halign: "right" }, 2: { halign: "right" }, 3: { halign: "right" }, 4: { halign: "right" }, 5: { halign: "right" } },
    didParseCell: alignTableHeaders("center", "right", "right", "right", "right", "right"),
  });

  let y = doc.lastAutoTable.finalY + 9;
  if (y > 244) {
    doc.addPage();
    y = 18;
  }
  section(pdfT(it ? "Prossimo passo" : "Next step"), y);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(pdfT(it ? "Censimento GPS - classificazione UNI 11248 - progettazione illuminotecnica - assegnazione prodotti - proposta tecnica finale in VIMALUX Planner" : "GPS census - UNI 11248 classification - photometric design - product assignment - final technical proposal in VIMALUX Planner"), 14, y + 6, { maxWidth: 182 });
  const disclaimer = pdfT(it ? "Studio preliminare non vincolante, condivisibile con il cliente. Non costituisce un'offerta commerciale definitiva, che richiede autorizzazione VIMALUX. Le quantità definitive, il censimento GPS, la classificazione stradale, le verifiche UNI 11248, la progettazione illuminotecnica e l'assegnazione finale dei prodotti saranno sviluppati tramite VIMALUX Planner." : "Non-binding preliminary study, shareable with the client. It is not a final commercial offer, which requires VIMALUX authorization. Final quantities, the GPS census, road classification, UNI 11248 verification, photometric design and final product assignment will be developed through VIMALUX Planner.");
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(disclaimer, 14, y + 18, { maxWidth: 182 });

  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    doc.setDrawColor(203, 213, 225);
    doc.line(14, 281, 196, 281);
    doc.setFontSize(7);
    doc.setTextColor(100);
    doc.text(`${project.project.businessCaseId}  |  ${project.project.date}  |  VIMALUX Intelligence`, 14, 286);
    doc.text(`${pdfT(it ? "Pagina" : "Page")} ${page} ${pdfT(it ? "di" : "of")} ${pages}  |  v1.0`, 164, 286);
  }
  if (options.save !== false) doc.save(`VIMALUX_${project.project.businessCaseId || "Business_Case"}.pdf`);
  return doc;
}
