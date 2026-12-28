import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { defaultProject, migrateProject } from "./model.js";
import { calculateBusinessCase } from "./calculations.js";
import { energyBreakdown } from "./customerEnergyBreakdown.js";
import { proposalSolutionScope } from "./proposalSolutionScope.js";

const near = (actual, expected, tolerance = 0.0001) => assert.ok(
  Math.abs(actual - expected) < tolerance,
  `expected ${expected}, got ${actual}`,
);

function molinaro({ retain = false, powerAid = true } = {}) {
  const p = defaultProject({ applyStoredDefaults: false });
  p.language = "it";
  p.solution = { ...p.solution, retainExistingFixedDimming: retain, smartEnabled: true, cmsEnabled: true, powerAidEnabled: powerAid };
  p.assumptions = { ...p.assumptions, operatingHours: 4200, energyPrice: 0.26,
    cloPercent: 10, powerAidPercent: 40, powerAidCustomerFeePercent: 20,
    existingMaintenance: 25, newMaintenance: 5, analysisPeriod: 11,
    serviceAgreementPeriod: 11, contractYears: 11, powerAidServicePeriod: 11, energyEscalation: 2 };
  const makeGroup = (quantity, existingWattage, newWattage, id) => ({
    ...p.groups[0], id, name: id, quantity, technology: "LED",
    existingWattage, projectLedWattage: newWattage, existingSystemFactor: 1,
    existingDimmingProfile: "fixed", existingDimmingMethod: "profile",
    existingFullPowerHours: 6.5, existingReducedHours: 5, existingReducedLoadPercent: 70,
    proposedProductId: "led-40", smartAssigned: true, powerAidAssigned: true,
  });
  p.groups = [makeGroup(34, 60, 55, "a"), makeGroup(11, 40, 30, "b")];
  return p;
}

test("legacy cases keep their old energy assumption until retention is explicitly enabled", () => {
  const saved = molinaro({retain: false});
  delete saved.solution.retainExistingFixedDimming;
  const migrated = migrateProject(saved);
  assert.equal(migrated.solution.retainExistingFixedDimming, false);
  assert.equal(defaultProject({applyStoredDefaults:false}).solution.retainExistingFixedDimming, true);
  const old = calculateBusinessCase(migrated, {publish:false});
  near(old.installedLedKwh, 9240);
  near(old.ledKwh, 9240);
  near(old.retainedFixedDimmingSavingKwh, 0);
  near(old.energySaving, (old.baselineKwh-old.finalKwh)*.26);
  assert.ok(old.ledSavingKwh < 0, "negative LED contribution is not silently discarded");
  near(old.cashFlowRows[0].grossBenefit, old.grossBenefit);
  near(old.cashFlowRows[0].netCashFlow, old.customerAnnualNetBenefit);
});

test("like-for-like retains existing profile on new LED before CLO and PowerAiD", () => {
  const project = molinaro({retain:true});
  const result = calculateBusinessCase(project, {publish:false});
  near(result.installedLedKwh, 9240);
  near(result.baselineKwh, 10416 * (1-(5/11.5)*.30));
  near(result.retainedFixedDimmingSavingKwh, 9240*(5/11.5)*.30);
  near(result.ledKwh, result.installedLedKwh-result.retainedFixedDimmingSavingKwh);
  near(result.cloSavingKwh, result.ledKwh*.10);
  near(result.afterCloKwh, result.ledKwh*.90);
  near(result.powerAidSavingKwh, result.afterCloKwh*.40);
  near(result.finalKwh, result.afterCloKwh*.60);
  near(result.energySaving, (result.baselineKwh-result.finalKwh)*.26);
  near(result.powerAidCustomerFee, result.powerAidSavingKwh*.26*.20);
  near(result.cashFlowRows[0].grossBenefit, result.grossBenefit);
  near(result.cashFlowRows[0].netCashFlow, result.customerAnnualNetBenefit);
  assert.ok(result.finalKwh < calculateBusinessCase(molinaro({retain:false}), {publish:false}).finalKwh);
  const bridge = energyBreakdown(result);
  assert.equal(bridge.reconciled, true);
  near(bridge.components.reduce((s,entry)=>s+entry.value,0),bridge.total);
  assert.ok(bridge.rows.some((row)=>row.key==="fixed" && row.value>0));
  const scope = proposalSolutionScope(result,{}, "it");
  assert.match(scope.existingDimmingRows[1][1], /Mantenuto/);
  assert.equal(scope.adaptive, "Adaptive Dimming");
  assert.match(scope.adaptiveNoteRows[0][1], /dopo LED, eventuale profilo fisso e CLO/);
});

test("no double attribution when a group has no original fixed dimming", () => {
  const p = molinaro({retain:true});
  p.groups.forEach((g)=>{g.existingDimmingProfile="none";});
  const result=calculateBusinessCase(p,{publish:false});
  near(result.retainedFixedDimmingSavingKwh,0);
  near(result.ledKwh,9240);
  near(result.cloSavingKwh,924);
  near(result.powerAidSavingKwh,3326.4);
});

test("PowerAiD disabled keeps LED, fixed schedule and CLO but creates no adaptive fee", () => {
  const result=calculateBusinessCase(molinaro({retain:true,powerAid:false}),{publish:false});
  near(result.powerAidSavingKwh,0);
  near(result.powerAidCustomerFee,0);
  near(result.finalKwh,result.afterCloKwh);
});

test("offer and UI must explicitly disclose opt-in, additional AD, annual reconciliation and normative limitations",()=>{
  const app=readFileSync(new URL("./App.jsx",import.meta.url),"utf8");
  const pdf=readFileSync(new URL("./preliminaryProposalV2.js",import.meta.url),"utf8");
  const report=readFileSync(new URL("./customerEnergyBreakdown.js",import.meta.url),"utf8");
  assert.match(app,/data-testid="retain-fixed-dimming"/);
  assert.match(app,/update\(\["solution","retainExistingFixedDimming"\]/);
  assert.match(pdf,/conguaglio annuale su kWh/);
  assert.match(pdf,/Adaptive Dimming variabile con acconti/);
  assert.match(report,/non garantisce il rispetto delle norme illuminotecniche/);
});
