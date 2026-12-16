import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { jsPDF } from "jspdf";
import { defaultProject } from "./model.js";
import { compareHybridSolutions, standardAlternatives } from "./hybridComparison.js";
import { appendHybridComparisonPdfPage } from "./hybridComparisonPdf.js";

function fixture() {
  const project = defaultProject({ applyStoredDefaults: false });
  project.language = "it";
  project.project.businessCaseId = "BC-777332";
  project.customer.name = "Guardia Sanframondi";
  project.groups = [
    { id: "molinaro34", name: "34 x 60 W", quantity: 34, technology: "LED", existingWattage: 60, existingSystemFactor: 1, upgradeSelected: true, proposedProductId: "hybrid-55", projectLedWattage: 52, smartAssigned: true, powerAidAssigned: true },
    { id: "molinaro11", name: "11 x 40 W", quantity: 11, technology: "LED", existingWattage: 40, existingSystemFactor: 1, upgradeSelected: true, proposedProductId: "grid-30", projectLedWattage: 30, smartAssigned: true, powerAidAssigned: true },
  ];
  project.catalogue.led = [
    { id: "hybrid-55", model: "HYBRID-ENBY-55", productCategory: "STREET", wattage: 55, salesPrice: 290, costPrice: 239, hybrid: true, pvWp: 45, batteryWh: 230, usableBatteryWh: 207, solarModeW: 60, batteryRoundtripEfficiencyPercent: 90, active: true },
    { id: "grid-50", model: "MANTA-50", productCategory: "STREET", wattage: 50, salesPrice: 150, costPrice: 100, active: true, hybrid: false },
    { id: "grid-30", model: "MANTA-30", productCategory: "STREET", wattage: 30, salesPrice: 135, costPrice: 90, active: true, hybrid: false },
  ];
  project.solution.smartEnabled = true;
  project.solution.cmsEnabled = true;
  project.solution.powerAidEnabled = true;
  project.assumptions.operatingHours = 4200;
  project.assumptions.energyPrice = 0.34;
  project.assumptions.cloPercent = 15;
  project.assumptions.powerAidPercent = 40;
  project.assumptions.serviceAgreementPeriod = 11;
  project.assumptions.financingPeriod = 10;
  project.assumptions.analysisPeriod = 11;
  project.assumptions.discountRate = 5;
  project.assumptions.officialOfferCapex = 0;
  project.assumptions.hybridSolarLocation = {
    query: "Guardia Sanframondi", resolvedName: "Guardia Sanframondi",
    latitude: 41.2564, longitude: 14.59851,
    monthlyYieldKwhPerKwp: [46.05, 60.59, 95.08, 124.5, 150.2, 166.31, 180.38, 158.96, 114.4, 83.85, 50.07, 42.15],
    annualYieldKwhPerKwp: 1272.54,
  };
  project.hybridComparison = { alternativeProductIds: { molinaro34: "grid-50" }, batteryReplacementYear: 0, batteryReplacementCostPerUnit: 0, extraAnnualMaintenancePerUnit: 0 };
  return project;
}

test("Molinaro 45 lights: only the 34 Hybrid lamps change between comparables", () => {
  const project = fixture();
  const before = structuredClone(project);
  const c = compareHybridSolutions(project);
  assert.equal(c.ready, true, c.issues?.join(" "));
  assert.equal(c.hybridCount, 34);
  assert.equal(c.totalLuminaires, 45);
  assert.equal(c.rows.length, 2, "All 45 replacement luminaires must appear in both scenarios");
  assert.equal(c.rows[0].projectWattage, 52);
  assert.equal(c.rows[0].quantity, 34);
  assert.equal(c.rows[1].quantity, 11);
  assert.equal(c.rows[1].hybridSelected, false, "11 regular LED luminaires stay unchanged");
  assert.ok(c.annualGridSavingKwh > 0);
  assert.equal(c.standard.hybridSolarSavingKwh, 0);
  assert.ok(c.hybrid.hybridSolarSavingKwh > 0);
  assert.equal(c.rows[0].standardWattage, 50);
  assert.equal(c.rows[0].hybridWattage, 52);
  assert.ok(Math.abs(c.annualGridSavingKwh - (c.standard.finalKwh - c.hybrid.finalKwh)) < 1e-8);
  assert.ok(Math.abs(c.capexPremium - 34 * (290 - 150)) < 0.01);
  assert.ok(Math.abs(c.annualGridSavingEUR - c.annualGridSavingKwh * 0.34) < 0.01);
  assert.equal(c.batteryIncludedAtPurchase, true);
  assert.deepEqual(project, before, "comparison must never mutate the original Business Case");
});

test("Battery initial cost is included once and future replacement is optional explicit expense", () => {
  const p = fixture();
  const before = compareHybridSolutions(p);
  assert.equal(before.batteryFutureReplacementModelled, false);
  p.hybridComparison.batteryReplacementYear = 10;
  p.hybridComparison.batteryReplacementCostPerUnit = 80;
  const after = compareHybridSolutions(p);
  assert.equal(after.batteryFutureReplacementModelled, true);
  assert.equal(after.capexPremium, before.capexPremium);
  const year10 = after.projections[0].cashFlowRows.find(row => row.year === 10);
  assert.equal(year10.batteryRenewal, 34 * 80);
  assert.ok(after.projections[0].npv < before.projections[0].npv);
  assert.ok(after.projections[1].npv < before.projections[1].npv);
  assert.ok(Math.abs(after.projections[0].npv - (before.projections[0].npv - (34 * 80 / 1.05 ** 10))) < 0.01);
});

test("No price comparison when alternative missing or incompatible, and no imaginary alternative", () => {
  const p = fixture();
  p.hybridComparison.alternativeProductIds = {};
  assert.equal(compareHybridSolutions(p).ready, false);
  p.hybridComparison.alternativeProductIds.molinaro34 = "hybrid-55";
  assert.equal(compareHybridSolutions(p).ready, false);
  p.hybridComparison.alternativeProductIds.molinaro34 = "grid-50";
  p.assumptions.hybridSolarLocation = {};
  p.assumptions.hybridSolarYieldKwhPerKwp = 0;
  assert.equal(compareHybridSolutions(p).ready, false);
});

test("Products and their prices are chosen from catalog; only grid-type alternatives are offered", () => {
  const p = fixture();
  const alternatives = standardAlternatives(p, p.catalogue.led[0]);
  assert.equal(alternatives[0].id, "grid-50");
  assert.ok(alternatives.every(x => !x.hybrid && x.productCategory === "STREET"));
});

test("Comparison PDF page appears only after both scenarios have validated prices and solar data", () => {
  const p = fixture();
  const doc = new jsPDF();
  assert.equal(appendHybridComparisonPdfPage(doc, p), true);
  assert.equal(doc.getNumberOfPages(), 2);
  assert.ok(doc.output("arraybuffer").byteLength > 1000);
  p.hybridComparison.alternativeProductIds = {};
  assert.equal(appendHybridComparisonPdfPage(doc, p), false);
  assert.equal(doc.getNumberOfPages(), 2);
});

test("Per-row A/B wattage overrides give independently calculated consumption without altering the underlying case", () => {
  const p = fixture();
  const old = structuredClone(p);
  const c0 = compareHybridSolutions(p);
  p.hybridComparison.standardWattages = { molinaro34: 52 };
  const same = compareHybridSolutions(p);
  assert.ok(Math.abs(same.standard.ledKwh - same.hybrid.ledKwh) < 1e-8);
  assert.ok(Math.abs(same.annualGridSavingKwh - same.hybrid.hybridSolarSavingKwh) < 1e-8);
  assert.notEqual(c0.standard.ledKwh, same.standard.ledKwh);
  assert.equal(old.hybridComparison.standardWattages, undefined);
});

test("Comparison selects both A grid and B hybrid independently, including starting from standard LED", () => {
  const p = fixture();
  p.groups[0].proposedProductId = "grid-50";
  p.groups[0].projectLedWattage = 50;
  p.hybridComparison.alternativeProductIds = {};
  p.hybridComparison.hybridProductIds = { molinaro34: "hybrid-55" };
  const c = compareHybridSolutions(p);
  assert.equal(c.ready, true, c.issues.join(" "));
  assert.equal(c.hybridCount, 34);
  assert.equal(c.rows[0].standardProductId, "grid-50");
  assert.equal(c.rows[0].hybridProductId, "hybrid-55");
  assert.equal(c.rows[0].standardWattage, 50);
  assert.equal(c.rows[0].hybridWattage, 55);
  assert.equal(c.rows[1].standardProductId, "grid-30");
  assert.equal(c.rows[1].hybridProductId, "grid-30");
  assert.equal(c.rows[1].hybridSelected, false);
});

test("Comparison is a dedicated main workflow tab, not embedded into the standard Solution or Report pages", () => {
  const app = requireSource("App.jsx");
  assert.match(app, /data-intelligence-view="hybridComparison"/);
  assert.match(app, /view === "hybridComparison" &&/);
  const solution = app.match(/view === "solution" && ([\s\S]*?)\}\{view === "additionalCosts"/)?.[1] || "";
  assert.doesNotMatch(solution, /HybridComparisonPanel/);
  const report = app.match(/view === "report" && ([\s\S]*?)\}\{/)?.[1] || "";
  assert.doesNotMatch(report, /HybridComparisonPanel/);
  const reportSource = requireSource("report.js");
  assert.doesNotMatch(reportSource, /appendHybridComparisonPdfPage/);
});

function requireSource(file) {
  return requireSourceFile(new URL(file, import.meta.url));
}
function requireSourceFile(url) {
  return fs.readFileSync(url, "utf8");
}

test("Molinaro stale source price is never inherited: Hybrid catalogue 290 EUR versus MANTA 150 EUR", () => {
  const p = fixture();
  p.groups[0].projectLedPrice = 114; // stale override from earlier MANTA selection
  const base = structuredClone(p);
  const c = compareHybridSolutions(p);
  assert.equal(c.ready, true, c.issues.join(" "));
  assert.equal(c.rows[0].originalProjectPrice, 114);
  assert.equal(c.rows[0].hybridPrice, 290);
  assert.equal(c.rows[0].standardPrice, 150);
  assert.equal(c.capexPremium, 34 * (290 - 150));
  assert.ok(c.warnings.some((m) => /114.*290/.test(m)));
  assert.equal(c.hybrid.groupRows.find((r) => r.quantity === 34).salesTotal, 34 * 290);
  assert.deepEqual(p, base, "source BC price must not be changed");
});

test("Each scenario has independent explicit unit price; selecting the same product uses A price", () => {
  const p = fixture();
  p.groups[0].projectLedPrice = 114;
  p.hybridComparison.standardPrices = { molinaro34: 140 };
  p.hybridComparison.hybridPrices = { molinaro34: 310 };
  const c = compareHybridSolutions(p);
  assert.equal(c.rows[0].standardPrice, 140);
  assert.equal(c.rows[0].hybridPrice, 310);
  assert.equal(c.capexPremium, 34 * (310 - 140));
  p.hybridComparison.hybridProductIds = { molinaro34: "__same__" };
  const d = compareHybridSolutions(p);
  assert.equal(d.rows[0].hybridPrice, 140);
  assert.equal(d.rows[0].hybridWattage, d.rows[0].standardWattage);
  assert.equal(d.ready, false, "No Hybrid selected means no solar comparison");
});

test("Difference label stays blank until both A and B products have been chosen", () => {
  const p = fixture();
  p.hybridComparison.alternativeProductIds = {};
  p.groups[0].projectLedPrice = 114;
  const partial = compareHybridSolutions(p);
  assert.equal(partial.ready, false);
  assert.equal(partial.rows[0].standardProductId, "");
  assert.equal(partial.rows[0].standardPrice, 0);
  assert.equal(partial.rows[0].hybridPrice, 290);
  assert.ok(partial.warnings.some((m) => /114.*290/.test(m)));
  const panel = requireSource("HybridComparisonPanel.jsx");
  assert.match(panel, /row.standardProduct && row.hybridProduct \? euro\(row.hybridPrice - row.standardPrice/);
});

test("Molinaro 11-year service term is primary NPV; 10/15 years remain reference scenarios", () => {
  const p = fixture();
  const c = compareHybridSolutions(p);
  assert.equal(c.ready, true, c.issues.join(" "));
  assert.equal(c.projectYears, 11);
  assert.equal(c.projectProjection.years, 11);
  assert.equal(c.projectProjection.cashFlowRows.length, 11);
  assert.deepEqual(c.projections.map(x => x.years), [11, 10, 15]);
  assert.ok(c.projectProjection.npv > c.projections.find(x => x.years === 10).npv);
  assert.ok(c.projectProjection.npv < c.projections.find(x => x.years === 15).npv);
  const old = c.projectProjection.npv;
  p.assumptions.financingPeriod = 5; // should not change NPV investment horizon
  assert.equal(compareHybridSolutions(p).projectProjection.npv, old);
  p.assumptions.serviceAgreementPeriod = 12;
  assert.equal(compareHybridSolutions(p).projectYears, 12);
  assert.equal(compareHybridSolutions(p).projectProjection.cashFlowRows.length, 12);
  p.assumptions.serviceAgreementPeriod = 10;
  assert.deepEqual(compareHybridSolutions(p).projections.map(x => x.years), [10, 15], "No repeated 10-year horizon");
});

test("Battery initial purchase is included; life and warranty are disclosed and replacement is required if life ends during project", () => {
  const p = fixture();
  const unknown = compareHybridSolutions(p);
  assert.equal(unknown.ready, true);
  assert.equal(unknown.batteryExpectedLifeYears, 0);
  assert.equal(unknown.batteryWarrantyYears, 0);
  assert.ok(unknown.warnings.some(x => /Vita utile batteria non documentata/.test(x)));
  assert.ok(unknown.warnings.some(x => /Garanzia batteria non documentata/.test(x)));
  p.hybridComparison.batteryExpectedLifeYears = 7;
  p.hybridComparison.batteryWarrantyYears = 5;
  const incomplete = compareHybridSolutions(p);
  assert.equal(incomplete.ready, false);
  assert.ok(incomplete.issues.some(x => /inferiore alla durata del progetto/.test(x)));
  const blockedDoc = new jsPDF();
  assert.equal(appendHybridComparisonPdfPage(blockedDoc, p), false, "Cannot export a known-short-lived battery without a replacement plan");
  p.hybridComparison.batteryReplacementYear = 7;
  p.hybridComparison.batteryReplacementCostPerUnit = 80;
  const complete = compareHybridSolutions(p);
  assert.equal(complete.ready, true, complete.issues.join(" "));
  assert.equal(complete.batteryExpectedLifeYears, 7);
  assert.equal(complete.batteryWarrantyYears, 5);
  assert.equal(complete.batteryFutureReplacementModelled, true);
  assert.equal(complete.projectProjection.cashFlowRows[6].batteryRenewal, 34 * 80);
  assert.ok(complete.projectProjection.npv < unknown.projectProjection.npv);
  assert.ok(Math.abs((unknown.projectProjection.npv - complete.projectProjection.npv) - (34 * 80 / 1.05 ** 7)) < 0.01);
});

test("PDF header uses safe ASCII difference label and highlights actual 11-year NPV and unknown battery life", () => {
  const p = fixture();
  const doc = new jsPDF();
  assert.equal(appendHybridComparisonPdfPage(doc, p), true);
  const raw = doc.output();
  assert.match(raw, /B - A/, "No unsupported Unicode minus in comparison PDF heading");
  assert.doesNotMatch(raw, /B"A/);
  assert.match(raw, /11 anni/, "Project horizon appears in rendered PDF content");
  assert.match(raw, /VAN PERIODO PROGETTO/);
  assert.match(raw, /Vita attesa/);
  assert.match(raw, /da verificare/);
  assert.match(raw, /NPV 10/);
  assert.match(raw, /NPV 15/);
  const ui = fs.readFileSync(new URL("./HybridComparisonPanel.jsx", import.meta.url), "utf8");
  assert.match(ui, /data-project-term-npv/);
  assert.match(ui, /batteryExpectedLifeYears/);
  assert.match(ui, /batteryWarrantyYears/);
});
