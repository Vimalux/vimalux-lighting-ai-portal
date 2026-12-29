import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { defaultProject } from "../src/model.js";
import { calculateBusinessCase } from "../src/calculations.js";
import { buildCustomerCapexDetail } from "../src/customerCapexDetail.js";
import { buildYearOneCustomerValuePhases } from "../src/customerValuePhases.js";
import { energyBreakdown } from "../src/customerEnergyBreakdown.js";
import { proposalSolutionScope } from "../src/proposalSolutionScope.js";

const near = (a,b) => assert.ok(Math.abs(a-b) < 0.00001*Math.max(1,Math.abs(a),Math.abs(b)), `Expected ${b}, got ${a}`);

function project({ retain=false, configured=55, ad=true }={}) {
  const p=defaultProject({applyStoredDefaults:false});
  p.language="it";
  p.customer={...p.customer,customerType:"esco_company"};
  p.solution={...p.solution,retainExistingFixedDimming:retain,smartEnabled:true,cmsEnabled:true,powerAidEnabled:ad,
    noLcuInstallationFee:true,cmsPortfolioPricingReferenceLuminaires:20000,powerAidOptionalAddOn:true,powerAidVariableReconciliationEnabled:true};
  p.assumptions={...p.assumptions,operatingHours:4200,energyPrice:.26,energyEscalation:2,cloPercent:10,powerAidPercent:40,
    powerAidCustomerFeePercent:20,powerAidSupplierSharePercent:70,existingMaintenance:25,newMaintenance:5,
    serviceAgreementPeriod:11,contractYears:11,powerAidServicePeriod:11,analysisPeriod:11,dealType:"cash",discountRate:5,vatRecoverability:"deductible",vatRecoverablePercent:100};
  p.catalogue.led=p.catalogue.led.map((x,i)=>i===0?{...x,id:"manta-test-55",name:"MANTA 55W",wattage:55,salesPrice:99}:x);
  const a={...p.groups[0],id:"mol-34",name:"34 lamps",quantity:34,technology:"LED",existingWattage:60,
    existingSystemFactor:1,projectLedWattage:configured,proposedProductId:"manta-test-55",upgradeSelected:true,
    existingDimmingProfile:"fixed",existingDimmingMethod:"profile",existingFullPowerHours:6.5,
    existingReducedHours:5,existingReducedLoadPercent:70,smartAssigned:true,powerAidAssigned:true};
  const b={...a,id:"mol-11",name:"11 lamps",quantity:11,existingWattage:40,projectLedWattage:30};
  p.groups=[a,b];return p;
}

test("45-point fixed profile and configured 52W are honored before CLO and extra Adaptive",()=>{
  const p=project({retain:true,configured:52});
  const r=calculateBusinessCase(p,{publish:false});
  near(r.nominalSystemKwh,10416);
  near(r.installedLedKwh,(34*52+11*30)*4.2);
  near(r.baselineKwh,10416*(1-.30*5/11.5));
  near(r.ledKwh,r.installedLedKwh*(1-.30*5/11.5));
  near(r.cloSavingKwh,r.ledKwh*.1);
  near(r.powerAidSavingKwh,r.afterCloKwh*.4);
  near(r.finalKwh,r.afterCloKwh*.6);
  near(r.powerAidCustomerFee,r.powerAidSavingKwh*.26*.2);
  const e=energyBreakdown(r);
  assert.equal(e.reconciled,true);
  near(e.components.reduce((s,x)=>s+x.value,0),e.total);
  assert.equal(e.components.find(x=>x.key==="fixed"),undefined);
  assert.ok(e.rows.some(x=>x.key==="fixed" && !x.saving));
  const cap=buildCustomerCapexDetail(p,r);
  assert.ok(cap.luminaires.some(x=>x.nominalWattage===55 && x.wattage===52));
});

test("old fixed profile not retained: chart remains consistent with actual NEGATIVE LED contribution",()=>{
  const r=calculateBusinessCase(project({retain:false,configured:55}),{publish:false});
  assert.ok(r.ledSavingKwh<0);
  const {phases,first}=buildYearOneCustomerValuePhases(r);
  const d=phases[0].display;
  near(d.ledSaving,r.ledSavingKwh*.26);
  near(d.grossBenefit,r.cashFlowRows[0].grossBenefit);
  near(d.customerSaving,r.cashFlowRows[0].netCashFlow);
  near(d.futureOperatingCost+d.servicePayment+d.investmentPayment+d.customerSaving,first.currentOperatingCost);
});

test("variable PowerAiD forecast follows saved energy tariff and matches 11-year cashflow & contract totals",()=>{
  const r=calculateBusinessCase(project({retain:true,configured:52}),{publish:false});
  for(const row of r.cashFlowRows) {
    near(row.powerAidCustomerFee,r.powerAidCustomerFee*Math.pow(1.02,row.year-1));
    near(row.powerAidCustomerFee,row.powerAidGrossSavingEUR*.2);
    near(row.netCashFlow,row.grossBenefit-row.serviceOpex-row.payment);
  }
  near(r.powerAidContractRevenue,r.cashFlowRows.reduce((s,x)=>s+x.powerAidCustomerFee,0));
  near(r.totalContractRevenue,r.totalCapex+r.cashFlowRows.reduce((s,x)=>s+x.serviceOpex,0));
  near(r.customerGrossContractValue,r.totalContractRevenue);
});

test("PowerAiD is optional and its fee disappears when switched off",()=>{
  const r=calculateBusinessCase(project({retain:true,configured:52,ad:false}),{publish:false});
  near(r.powerAidSavingKwh,0);near(r.powerAidCustomerFee,0);
  near(r.finalKwh,r.afterCloKwh);
  const scope=proposalSolutionScope(r,{},"it");
  assert.equal(scope.pilotRows.some(x=>/Attivazione Adaptive Dimming/.test(x[0])),false);
});

test("pilot terms and report labels include safeguards and no blank Planner page",()=>{
  const r=calculateBusinessCase(project({retain:true,configured:52}),{publish:false});
  const scope=proposalSolutionScope(r,{},"it");
  assert.ok(scope.scopeRows.some(x=>x[0].includes("Canone CMS")));
  assert.ok(scope.scopeRows.every(x=>!x[1].includes("20.000")));
  assert.ok(scope.existingDimmingRows[0][1].includes("kWh/anno"));
  assert.ok(scope.existingDimmingRows[1][1].includes("nuove") || scope.existingDimmingRows[1][1].includes("nuovo"));
  assert.ok(scope.pilotRows.every(x=>!x[0].includes("Sensore traffico")));
  assert.ok(buildCustomerCapexDetail(project({retain:true,configured:52}),r).luminaires.length>0);
  // A no-charge statement must not come from a stale pilot flag while
  // implementation CAPEX still has a nonzero price in the model.
  assert.equal(scope.scopeRows.some(x=>x[0] === "Configurazione LCU"), r.implementationCapex === 0);
  const pdf=readFileSync(new URL("../src/preliminaryProposalV2.js",import.meta.url),"utf8");
  const cap=readFileSync(new URL("../src/capexProposalPage.js",import.meta.url),"utf8");
  assert.ok(pdf.includes("plannerClose"));
  assert.ok(!pdf.includes('beginSection(it ? "Passaggio a VIMALUX Planner"'));
  assert.ok(pdf.includes("scope.scopeRows"));
  assert.ok(pdf.includes("conguaglio annuo"));
  assert.ok(cap.includes("W nom./config."));
});
