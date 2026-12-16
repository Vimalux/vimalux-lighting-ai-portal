import { compareHybridSolutions } from "./hybridComparison.js";
import { jsPDF } from "jspdf";

const format = (n, digits = 0) => Number.isFinite(Number(n))
  ? new Intl.NumberFormat("it-IT", { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(Number(n))
  : "—";

export function appendHybridComparisonPdfPage(doc, project) {
  const compared = compareHybridSolutions(project);
  if (!compared.ready) return false;
  const it = project.language === "it";
  doc.addPage();
  const head = (label, y, size = 10) => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(size);
    doc.setTextColor(15, 118, 110);
    doc.text(label, 15, y);
    doc.setTextColor(15, 23, 42);
  };
  const paragraph = (label, y, size = 8) => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(size);
    doc.setTextColor(71, 85, 105);
    const lines = doc.splitTextToSize(label, 178);
    doc.text(lines, 15, y);
    doc.setTextColor(15, 23, 42);
    return y + lines.length * (size * 0.43) + 4;
  };
  const row = (label, a, b, delta, y, shade = false) => {
    if (shade) {
      doc.setFillColor(239, 248, 247);
      doc.rect(14, y - 5, 182, 10, "F");
    }
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.text(label, 16, y + 1);
    doc.text(a, 100, y + 1, { align: "right" });
    doc.text(b, 150, y + 1, { align: "right" });
    doc.text(delta, 193, y + 1, { align: "right" });
    return y + 11;
  };

  head(it ? "SMART LED vs HYBRID SOLAR/GRID" : "SMART LED vs HYBRID SOLAR/GRID", 20, 14);
  let y = paragraph(it
    ? "Confronto a parità di quantità e profili CLO/Adaptive. Le potenze effettive A/B possono differire: verificare equivalenza fotometrica. La batteria è inclusa nel prezzo Hybrid."
    : "Comparison at identical quantity and CLO/Adaptive profiles. A/B wattage can differ: verify photometric equivalence. Battery is included in the Hybrid price.", 28);
  head(it ? "Analisi dei due scenari" : "Scenario comparison", y, 10); y += 12;
  y = row("", "A - Smart LED", "B - Hybrid", "B - A", y, true);
  y = row(it ? "CAPEX complessivo" : "Project CAPEX",
    format(compared.standard.totalCapex) + " EUR", format(compared.hybrid.totalCapex) + " EUR", format(compared.capexPremium) + " EUR", y);
  y = row(it ? "Prelievo rete (kWh/anno)" : "Grid electricity (kWh/year)",
    format(compared.standard.finalKwh), format(compared.hybrid.finalKwh), format(-compared.annualGridSavingKwh), y, true);
  y = row(it ? "Energia rete (EUR/anno)" : "Grid electricity cost (EUR/year)",
    format(compared.standard.finalKwh * Number(project.assumptions?.energyPrice || 0)), format(compared.hybrid.finalKwh * Number(project.assumptions?.energyPrice || 0)), format(-compared.annualGridSavingEUR), y);
  y = row(it ? "Payback complessivo (anni)" : "Project payback (years)",
    format(compared.standard.payback, 1), format(compared.hybrid.payback, 1), "—", y, true);

  y += 6;
  head(it ? "Convenienza del sovrapprezzo Hybrid" : "Value of the hybrid premium", y, 10); y += 10;
  y = paragraph((it ? "Armature valutate: " : "Hybrid luminaires: ") + format(compared.hybridCount)
    + "   |   " + (it ? "Extra CAPEX: " : "Extra CAPEX: ") + format(compared.capexPremium) + " EUR"
    + "   |   " + (it ? "Risparmio aggiuntivo anno 1: " : "Extra net first-year saving: ")
    + format(compared.netAdditionalAnnualSavingEUR) + " EUR", y);
  y = paragraph((it ? "Rientro semplice: " : "Simple payback: ") + format(compared.simpleExtraPayback, 1) + (it ? " anni" : " years"), y);
  // Project's selected service horizon is primary; 10/15-year values are benchmarks.
  y = paragraph((it ? "VAN PERIODO PROGETTO " : "PROJECT-TERM NPV ") + compared.projectYears
    + (it ? " anni: " : " years: ") + format(compared.projectProjection.npv) + " EUR", y, 9);
  y = paragraph(compared.projections.filter((projection) => projection.years !== compared.projectYears)
    .map((projection) => `NPV ${projection.years} ${it ? "anni (riferimento)" : "years (reference)"}: ${format(projection.npv)} EUR`)
    .join("   |   "), y, 7.5);
  y = paragraph(it
    ? "VAN differenziale non finanziario: include differenza CAPEX, risparmio netto sui prelievi, eventuali costi aggiuntivi configurati; non rappresenta una revisione del contratto ESCO."
    : "Incremental unfinanced NPV includes upfront price difference, additional grid savings and configured extra costs; it does not revise an existing ESCO contract.", y);
  y = paragraph(it
    ? `Batteria inclusa nel prezzo dell'armatura Hybrid. Vita attesa: ${compared.batteryExpectedLifeYears || "da verificare"} ${compared.batteryExpectedLifeYears ? "anni" : ""}; garanzia: ${compared.batteryWarrantyYears || "da verificare"} ${compared.batteryWarrantyYears ? "anni" : ""}. Sostituzione: ${compared.batteryFutureReplacementModelled ? "compresa come costo futuro configurato" : "NON conteggiata"}.`
    : `Battery included in Hybrid purchase price. Expected life: ${compared.batteryExpectedLifeYears || "unverified"} ${compared.batteryExpectedLifeYears ? "years" : ""}; warranty: ${compared.batteryWarrantyYears || "unverified"} ${compared.batteryWarrantyYears ? "years" : ""}. Future replacement: ${compared.batteryFutureReplacementModelled ? "modelled as configured" : "NOT modelled"}.`, y);
  if (compared.warnings.length) for (const warning of compared.warnings) y = paragraph(warning, y, 7);
  y += 4;
  head(it ? "Prodotti selezionati per confronto" : "Compared products", y, 9); y += 8;
  for (const item of compared.rows) {
    y = paragraph(`${format(item.quantity)} x ${item.standardProductName} (${format(item.standardPrice)} EUR) / ${item.hybridProductName} (${format(item.hybridPrice)} EUR)`, y, 7);
  }
  if (y < 265) paragraph(it
    ? "Studio preliminare soggetto a conferma fotometrica, producibilità solare invernale, degrado, prezzo finale, garanzia batterie e condizioni di finanziamento. Nessuna autorizzazione commerciale implicita."
    : "Preliminary estimate subject to photometric verification, winter solar yield, degradation, price confirmation, battery warranty and financing terms. Not an approved commercial offer.", Math.max(y + 5, 240), 7);
  return true;
}


// Standalone export; only accessible from the dedicated Comparison menu.
export function generateHybridComparisonPdf(project, { save = true } = {}) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  if (!appendHybridComparisonPdfPage(doc, project)) return null;
  doc.deletePage(1);
  if (save) doc.save(`VIMALUX_Confronto_LED_Hybrid_${project.project?.businessCaseId || "Business_Case"}.pdf`);
  return doc;
}
