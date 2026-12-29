import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { defaultProject } from "../src/model.js";
import { calculateBusinessCase } from "../src/calculations.js";
import { proposalSolutionScope } from "../src/proposalSolutionScope.js";

function project({ newWattage=52, cmsPrice=2.5, adFeePercent=20, keep=true, implementationPrice=0 }={}) {
  const p = defaultProject({ applyStoredDefaults:false });
  p.language = "it";
  p.solution = { ...p.solution, smartEnabled:true, cmsEnabled:true, powerAidEnabled:true, retainExistingFixedDimming: keep,
    cmsPortfolioPricingReferenceLuminaires: 20000, noLcuInstallationFee:true };
  p.assumptions = { ...p.assumptions, operatingHours:4200, powerAidPercent:40, powerAidCustomerFeePercent:adFeePercent };
  p.pricing = { ...p.pricing, overrides: { ...p.pricing.overrides,
    "lcu-1": { annualSalesPrice:cmsPrice, implementationSalesPrice:implementationPrice } } };
  const existing = { ...p.groups[0], technology:"LED", existingDimmingProfile:"fixed",
    existingDimmingMethod:"profile", existingFullPowerHours:6.5,
    existingReducedHours:5, existingReducedLoadPercent:70, upgradeSelected:true };
  p.groups = [
    { ...existing, id:"r1", quantity:34, existingWattage:60, projectLedWattage:newWattage, smartAssigned:true,powerAidAssigned:true },
    { ...existing, id:"r2", quantity:11, existingWattage:40, projectLedWattage:30, smartAssigned:true,powerAidAssigned:true },
  ];
  return p;
}

test("PowerAiD calculated fee rate is the Business Case assumption, not a hardcoded 20 percent or CMS tariff",()=>{
  for (const adFeePercent of [20,30,45]) {
    const p = project({adFeePercent});
    const result = calculateBusinessCase(p,{publish:false});
    assert.ok(Math.abs(result.powerAidCustomerFee - result.powerAidGrossSavingEUR * adFeePercent / 100) < 0.00001);
  }
  const offerSource = readFileSync(new URL("../src/preliminaryProposalV2.js",import.meta.url),"utf8");
  assert.match(offerSource,/project\.assumptions\?\.powerAidCustomerFeePercent/);
  assert.match(offerSource,/Se la quota contrattuale definitiva sara diversa/);
  assert.doesNotMatch(offerSource,/Da verificare con Molinaro/);
  assert.doesNotMatch(offerSource,/totale 11 anni e una proiezione/);
});

test("Existing and retained fixed dimming preserve percentage but change kWh when LED watts change",()=>{
  const base = calculateBusinessCase(project(),{publish:false});
  const scope = proposalSolutionScope(base,{},"it");
  assert.ok(base.existingDimmingSavingKwh > base.retainedFixedDimmingSavingKwh);
  assert.ok(scope.existingDimmingRows[0][1].includes(`${Math.round(base.existingDimmingSavingKwh).toLocaleString("it-IT")}`));
  assert.ok(scope.existingDimmingRows[1][1].includes(`${Math.round(base.retainedFixedDimmingSavingKwh).toLocaleString("it-IT")}`));
  assert.match(scope.existingDimmingRows[1][1],/calcolato dalle potenze LED configurate/);
  assert.match(scope.existingDimmingRows[1][1],/Non e un risparmio extra/);
  const higher = calculateBusinessCase(project({newWattage:60}),{publish:false});
  assert.ok(higher.retainedFixedDimmingSavingKwh > base.retainedFixedDimmingSavingKwh);
  assert.ok(Math.abs(higher.existingDimmingSavingKwh-base.existingDimmingSavingKwh)<0.000001);
  assert.ok(Math.abs(base.powerAidSavingKwh - base.afterCloKwh*.4)<0.000001);
});

test("CMS rate in PDF scope follows project pricing only; no portfolio-volume promotion",()=>{
  const first = calculateBusinessCase(project({cmsPrice:2.5}),{publish:false});
  const second = calculateBusinessCase(project({cmsPrice:6}),{publish:false});
  const a = proposalSolutionScope(first,{},"it").scopeRows;
  const b = proposalSolutionScope(second,{},"it").scopeRows;
  assert.ok(a.some(([k,v])=>k.startsWith("Canone CMS") && v.includes("2,50 EUR/punto")));
  assert.ok(b.some(([k,v])=>k.startsWith("Canone CMS") && v.includes("6,00 EUR/punto")));
  assert.ok(a.every(([k,v])=>!k.includes("volume") && !v.includes("20.000")));
  assert.ok(b.every(([k,v])=>!k.includes("volume") && !v.includes("20.000")));
});

test("LCU zero-charge text depends on actual line price, never a stale pilot flag",()=>{
  const noCharge = calculateBusinessCase(project({implementationPrice:0}),{publish:false});
  const charge = calculateBusinessCase(project({implementationPrice:4}),{publish:false});
  assert.equal(proposalSolutionScope(noCharge,{},"it").scopeRows.some(([k])=>k==="Configurazione LCU"),true);
  assert.equal(proposalSolutionScope(charge,{},"it").scopeRows.some(([k])=>k==="Configurazione LCU"),false);
});

test("Generic report generator contains no Molinaro/Guardia/20k customer-specific wording",()=>{
  const src = readFileSync(new URL("../src/preliminaryProposalV2.js",import.meta.url),"utf8")
     + readFileSync(new URL("../src/proposalSolutionScope.js",import.meta.url),"utf8");
  assert.doesNotMatch(src,/Molinaro|Guardia Sanframondi|20\\.000/);
});
