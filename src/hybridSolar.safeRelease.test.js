import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { calculateHybridSolar } from "./hybridSolar.js";
import { mergeCatalogueProducts } from "./catalogueImport.js";

const hybrid = {
  id: "hybrid-60", name: "Hybrid 60W", wattage: 60, hybrid: true,
  pvWp: 45, batteryWh: 230, usableBatteryWh: 207, solarModeW: 60,
  batteryRoundtripEfficiencyPercent: 90, active: true,
};
function projectFor(municipality, yieldPerMonth = 100) {
  return {
    id: municipality,
    catalogue: { led: [hybrid, { id: "grid-30", hybrid: false, wattage: 30 }] },
    solution: { smartEnabled: true, cmsEnabled: true, powerAidEnabled: true },
    assumptions: {
      operatingHours: 4200, energyPrice: 0.29, cloPercent: 20, powerAidPercent: 40,
      hybridSolarLocation: {
        query: municipality, resolvedName: municipality,
        latitude: 41, monthlyYieldKwhPerKwp: Array(12).fill(yieldPerMonth),
      },
    },
    groups: [
      { id: "34-hybrid", quantity: 34, upgradeSelected: true, proposedProductId: "hybrid-60", projectLedWattage: 60 },
      { id: "11-grid", quantity: 11, upgradeSelected: true, proposedProductId: "grid-30", projectLedWattage: 30 },
    ],
  };
}

test("Molinaro 45-unit scenario counts solar contribution on only 34 hybrid units", () => {
  const result = calculateHybridSolar(projectFor("Guardia Sanframondi"));
  assert.equal(result.enabled, true);
  assert.equal(result.totalHybridUnits, 34);
  assert.equal(result.rows.length, 1);
  assert.equal(result.rows[0].pvWp, 45);
  assert.equal(result.totalPvKwh, 34 * 0.045 * 1200);
  assert.ok(result.totalUsableSolarKwh > 0);
  assert.ok(result.totalUsableSolarKwh <= result.totalSolarLoadKwh);
  assert.equal(result.totalSolarLoadKwh, 34 * 60 * 4200 / 1000 * 0.8 * 0.6);
  assert.ok(result.monthlyTotals.every((month) => month.usableSolarKwh <= month.loadKwh));
});

test("Solar data is isolated per municipality/project and does not change shared product", () => {
  const a = projectFor("Guardia Sanframondi", 100);
  const b = projectFor("Vicopisano", 80);
  const first = calculateHybridSolar(a);
  const second = calculateHybridSolar(b);
  assert.equal(first.location.resolvedName, "Guardia Sanframondi");
  assert.equal(second.location.resolvedName, "Vicopisano");
  assert.notEqual(first.totalPvKwh, second.totalPvKwh);
  assert.deepEqual(a.catalogue.led[0], b.catalogue.led[0]);
  assert.equal(calculateHybridSolar(a).totalPvKwh, first.totalPvKwh);
});

test("A grid-only project shows no hybrid contribution", () => {
  const project = projectFor("Guardia Sanframondi");
  project.groups[0].proposedProductId = "grid-30";
  const result = calculateHybridSolar(project);
  assert.equal(result.enabled, false);
  assert.equal(result.totalHybridUnits, 0);
  assert.equal(result.totalUsableSolarKwh, 0);
});

test("Generic Excel catalogue import cannot erase previously configured Hybrid battery and PV", () => {
  const old = [{ ...hybrid, weightKg: 12, pvEfficiencyPercent: 22 }];
  const imported = [{ ...hybrid, hybrid: false, pvWp: 0, batteryWh: 0, usableBatteryWh: 0, solarModeW: 0, weightKg: 0, pvEfficiencyPercent: 0, catalogueSource: "excel-master", salesPrice: 305 }];
  const next = mergeCatalogueProducts(old, imported).products[0];
  assert.equal(next.hybrid, true);
  assert.equal(next.pvWp, 45);
  assert.equal(next.batteryWh, 230);
  assert.equal(next.usableBatteryWh, 207);
  assert.equal(next.solarModeW, 60);
  assert.equal(next.salesPrice, 305);
});

test("Hybrid Solar location is edited in Solution, not the shared product catalogue", () => {
  const app = fs.readFileSync(new URL("./App.jsx", import.meta.url), "utf8");
  const catalogue = fs.readFileSync(new URL("./CatalogueExtended.jsx", import.meta.url), "utf8");
  const component = fs.readFileSync(new URL("./HybridSummary.jsx", import.meta.url), "utf8");
  assert.match(app, /view === "solution" && <>.*<HybridSummary key={project.id}/s);
  assert.doesNotMatch(catalogue, /<HybridSummary/);
  assert.match(app, /expectedProjectId && currentProject.id !== expectedProjectId/);
  assert.match(component, /setMunicipality\(storedLocation.query \|\| stripMunicipalityPrefix\(p.customer\?\.name \|\| ""\)\)/);
  assert.match(component, /No hybrid product assigned/);
});
