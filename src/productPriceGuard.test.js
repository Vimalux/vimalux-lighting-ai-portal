import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { changeGroupLuminaire, assignGroupUnitPrice, unitPriceRisk, effectiveGroupUnitPrice, unverifiedProductPrices } from "./productPriceGuard.js";
import { calculateBusinessCase } from "./calculations.js";
import { generateCustomerPdf } from "./report.js";
import { defaultProject } from "./model.js";
import { compareHybridSolutions } from "./hybridComparison.js";

const manta = { id: "manta-60", name: "MANTA 60", model: "MANTA-60", active: true, productCategory: "STREET", wattage: 60, salesPrice: 117, costPrice: 90 };
const manta30 = { id: "manta-30", name: "MANTA 30", model: "MANTA-30", active: true, productCategory: "STREET", wattage: 30, salesPrice: 114, costPrice: 80 };
const hybrid = { id: "hybrid-enby-55", name: "ENBY Hybrid 55", model: "ENBY Hybrid", productCategory: "STREET", wattage: 55, salesPrice: 290, costPrice: 220, active: true, hybrid: true, pvWp: 45, batteryWh: 230, usableBatteryWh: 207, solarModeW: 60, batteryRoundtripEfficiencyPercent: 90 };
function molinaro() {
  const p = defaultProject({ applyStoredDefaults: false });
  p.project.businessCaseId = "BC-777332";
  p.customer.name = "Guardia Sanframondi";
  p.catalogue.led = [manta, manta30, hybrid];
  p.groups = [
    { id: "hybrid34", name: "OTHER 60W", quantity: 34, technology: "LED", existingWattage: 60, upgradeSelected: true, proposedProductId: hybrid.id, projectLedWattage: 52, projectLedPrice: 114 },
    { id: "grid11", name: "OTHER 40W", quantity: 11, technology: "LED", existingWattage: 40, upgradeSelected: true, proposedProductId: manta30.id, projectLedWattage: 30, projectLedPrice: 114 },
  ];
  p.assumptions.officialOfferCapex = 0;
  p.assumptions.hybridSolarLocation = {
    query: "GUARDIA SANFRAMONDI", latitude: 41.2, longitude: 14.6,
    monthlyYieldKwhPerKwp: Array(12).fill(106), annualYieldKwhPerKwp: 1272,
  };
  p.hybridComparison = { alternativeProductIds: { hybrid34: manta.id }, extraAnnualMaintenancePerUnit: 0 };
  return p;
}

test("Molinaro legacy 114-EUR price for selected ENBY Hybrid at 290 EUR is flagged, not trusted", () => {
  const p = molinaro();
  const original = structuredClone(p);
  const issues = unverifiedProductPrices(p);
  assert.equal(issues.length, 1);
  assert.equal(issues[0].reason, "unverified-legacy-hybrid-price");
  assert.equal(issues[0].override, 114);
  assert.equal(issues[0].catalogue, 290);
  assert.equal(effectiveGroupUnitPrice(p.groups[0], hybrid), 290);
  const result = calculateBusinessCase(p);
  assert.equal(result.ledCapex, 34 * 290 + 11 * 114);
  const comparison = compareHybridSolutions(p);
  assert.equal(comparison.ready, true, comparison.issues.join(" "));
  assert.equal(comparison.rows[0].hybridPrice, 290);
  assert.equal(comparison.hybrid.ledCapex, result.ledCapex);
  assert.deepEqual(p, original, "Safety calculations may not silently change existing project data");
  assert.throws(() => generateCustomerPdf(p, result, { save: false }), /Customer PDF blocked/);
});

test("Replacing a product clears its prior manual price in individual and bulk flows", () => {
  const original = { id: "1", proposedProductId: manta.id, projectLedPrice: 114, projectLedPriceProductId: manta.id, projectLedWattage: 60 };
  const replaced = changeGroupLuminaire(original, hybrid);
  assert.equal(replaced.proposedProductId, hybrid.id);
  assert.equal(replaced.projectLedPrice, null);
  assert.equal(replaced.projectLedPriceProductId, null);
  assert.equal(replaced.projectLedWattage, 55);
  assert.equal(changeGroupLuminaire(original, manta).projectLedPrice, 114, "Same product preserves negotiated override");
  const groups = [original, { ...original, id: "2" }, { ...original, id: "3" }];
  const bulk = groups.map((group, i) => i <= 1 ? changeGroupLuminaire(group, hybrid) : group);
  assert.deepEqual(bulk.slice(0, 2).map((group) => group.projectLedPrice), [null, null]);
  assert.equal(bulk[2].projectLedPrice, 114);
  assert.equal(original.projectLedPrice, 114);
});

test("Manually confirmed hybrid price is valid only for the selected product ID", () => {
  const p = molinaro();
  p.groups[0] = assignGroupUnitPrice(p.groups[0], 114);
  assert.equal(p.groups[0].projectLedPriceProductId, hybrid.id);
  assert.equal(unverifiedProductPrices(p).length, 0);
  assert.equal(effectiveGroupUnitPrice(p.groups[0], hybrid), 114);
  assert.equal(calculateBusinessCase(p).ledCapex, 45 * 114);
  const differentProduct = changeGroupLuminaire(p.groups[0], manta);
  assert.equal(differentProduct.projectLedPrice, null);
  const forged = { ...p.groups[0], proposedProductId: manta.id };
  assert.equal(unitPriceRisk(forged, manta).reason, "belongs-to-another-product");
  assert.equal(effectiveGroupUnitPrice(forged, manta), 117);
  p.groups[0] = assignGroupUnitPrice(p.groups[0], null);
  assert.equal(calculateBusinessCase(p).ledCapex, 34 * 290 + 11 * 114);
});

test("Existing grid LED legacy overrides remain valid until explicitly changed", () => {
  const p = molinaro();
  p.groups[0] = assignGroupUnitPrice(p.groups[0], null);
  p.groups[1] = { ...p.groups[1], projectLedPrice: 101, projectLedPriceProductId: null };
  assert.equal(unverifiedProductPrices(p).length, 0);
  assert.equal(effectiveGroupUnitPrice(p.groups[1], manta30), 101);
});

test("UI blocks customer PDF and final commercial approval until price is resolved", () => {
  const app = fs.readFileSync(new URL("./App.jsx", import.meta.url), "utf8");
  const report = fs.readFileSync(new URL("./report.js", import.meta.url), "utf8");
  const approval = fs.readFileSync(new URL("./CommercialApprovalPanel.jsx", import.meta.url), "utf8");
  assert.match(app, /changeGroupLuminaire\(group, selected\)/);
  assert.match(app, /changeGroupLuminaire\(g, product\)/);
  assert.match(app, /assignGroupUnitPrice\(p\.groups\[x\.groupIndex\]/);
  assert.match(app, /data-price-safety-guard/);
  assert.match(app, /data-customer-pdf-price-block/);
  assert.match(report, /if \(priceIssues\.length\) throw new Error/);
  assert.match(approval, /data-commercial-price-block/);
  assert.match(approval, /pricesVerified && isFinalCommercialOfferAuthorized/);
});
