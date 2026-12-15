import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { defaultProject } from "../src/model.js";
import { calculateBusinessCase } from "../src/calculations.js";
import { customerAnalysisResult } from "../src/vat.js";
import { projectWithCustomerVatType, vatDefaultForCustomerType } from "../src/customerVatProfile.js";
import { customerCashMetrics, customerCashBasis } from "../src/customerCashPresentation.js";

const near = (a,b) => assert.ok(Math.abs(a-b)<1e-6,`${a} != ${b}`);
const modes = [
  ["municipality", "non_deductible", 0],
  ["esco_company", "deductible", 100],
  ["municipality", "partial", 50],
  ["esco_company", "partial", 25],
];
for (const dealType of ["cash", "finance", "noleggio_operativo"]) {
  for (const [type, mode, recoverable] of modes) {
    test(`${dealType}: customer cash presentation uses ${type}, ${recoverable}% recoverability`, () => {
      const project = projectWithCustomerVatType(defaultProject({applyStoredDefaults:false}), type);
      Object.assign(project.assumptions, {
        dealType, vatRecoverability:mode, vatRecoverablePercent:recoverable,
        vatHardwarePercent:22, vatDigitalPercent:22, vatMaintenancePercent:22,
        officialOfferCapex:22200, officialAnnualOpex:500,
        upfrontPayment:dealType==="cash"?0:2000,
        financingPeriod:10, financingYears:10, serviceAgreementPeriod:10, contractYears:10, analysisPeriod:10,
      });
      const snapshot=JSON.stringify(project);
      const raw=calculateBusinessCase(project,{publish:false});
      const view=customerAnalysisResult(raw);
      const first=raw.customerCashFlowRows[0];
      const m=customerCashMetrics(raw);
      assert.deepEqual(customerCashMetrics(view),m);
      assert.equal(m.recoverablePercent,recoverable);
      const factor=1+0.22*(1-recoverable/100);
      near(m.initialInvestment,(dealType==="cash"?22200:2000)*factor);
      near(m.annualNet,first.customerNetCashFlow);
      near(m.annualPayment,first.customerGrossPayment+first.customerGrossServiceOpex);
      assert.equal(m.breakEvenYear,raw.customerCashFlowRows.find(row=>row.customerCumulative>=0)?.year??null);
      near(m.npv,raw.customerCashNpv);
      near(m.lifecycle,raw.customerCashLifecycleResult);
      if(dealType==="cash") {
        near(m.annualService,500*factor);
        near(m.payback,m.initialInvestment/m.annualNet);
        near(m.roiPercent,m.annualNet/m.initialInvestment*100);
      } else {
        assert.equal(m.payback,raw.payback);
        assert.equal(m.roiPercent,raw.roiPercent);
      }
      if(dealType==="noleggio_operativo"){
        near(m.annualService,500);
        near(m.annualPayment,first.customerGrossPayment);
      }
      assert.equal(JSON.stringify(project),snapshot);
      assert.equal(raw.totalCapex,22200);
      assert.equal(raw.totalAnnualOpex,500);
      for(const lang of ["it","en","da","es"]) {
        const label=customerCashBasis({...project,language:lang},raw);
        assert.ok(label.includes("%"));
        assert.ok(label.includes(String(recoverable)));
      }
    });
  }
}
test("BC-098596 illustrative cash example reconciles year 3 with initial investment and net payment",()=>{
  const result={dealType:"cash",totalCapex:22200,totalAnnualOpex:500,payback:1.89,roiPercent:52.8,
    vatSummary:{recoverablePercent:0,municipalityCapexCash:27084},cashBreakEvenYear:2,
    customerCashFlowRows:[
      {year:1,customerGrossServiceOpex:610,customerGrossPayment:0,customerNetCashFlow:11621,customerCumulative:-15463},
      {year:2,customerGrossServiceOpex:610,customerGrossPayment:0,customerNetCashFlow:11826,customerCumulative:-3637},
      {year:3,customerGrossServiceOpex:610,customerGrossPayment:0,customerNetCashFlow:12035,customerCumulative:8398}
    ]};
  const m=customerCashMetrics(result);
  assert.equal(m.initialInvestment,27084);
  assert.equal(m.annualService,610);
  assert.equal(m.breakEvenYear,3);
  near(m.payback,27084/11621);
  near(m.roiPercent,11621/27084*100);
});
test("customer VAT defaults remain defaults; manual contract settings are preserved",()=>{
  assert.equal(vatDefaultForCustomerType("municipality").recoverablePercent,0);
  assert.equal(vatDefaultForCustomerType("esco_company").recoverablePercent,100);
  assert.equal(vatDefaultForCustomerType("other"),null);
  const p=projectWithCustomerVatType(defaultProject({applyStoredDefaults:false}),"esco_company");
  p.assumptions.vatRecoverability="partial"; p.assumptions.vatRecoverablePercent=65;
  const r=calculateBusinessCase(p,{publish:false});
  assert.equal(customerCashMetrics(r).recoverablePercent,65);
});
test("customer report and Economic Analysis entry points consume the shared model",()=>{
  for(const path of ["report.js","preliminaryProposalV2.js","proposalFinalVisualPages.js","proposalCostEvolutionPage.js","App.jsx","VatSettings.jsx"]){
    const src=readFileSync(new URL("../src/"+path,import.meta.url),"utf8");
    assert.match(src,/customerCashMetrics\(/,path);
  }
});
