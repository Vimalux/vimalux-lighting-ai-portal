import test from "node:test";
import assert from "node:assert/strict";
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
  assert.equal(c.rows.length, 1);
  assert.equal(c.rows[0].projectWattage, 52);
  assert.equal(c.rows[0].quantity, 34);
  assert.ok(c.annualGridSavingKwh > 0);
  assert.equal(c.standard.hybridSolarSavingKwh, 0);
  assert.ok(c.hybrid.hybridSolarSavingKwh > 0);
  assert.ok(Math.abs(c.standard.ledKwh - c.hybrid.ledKwh) < 1e-8);
  assert.ok(Math.abs(c.annualGridSavingKwh - c.hybrid.hybridSolarSavingKwh) < 1e-8);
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
