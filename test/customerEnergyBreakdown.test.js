import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import jsPDF from "jspdf";
import { energyBreakdown, annualServiceFeeBreakdown, energyLabels, energyChartPresentation, energyChartLabels } from "../src/customerEnergyBreakdown.js";
import { appendCustomerEnergyPage, energySummaryText } from "../src/customerEnergyPdf.js";

const molinaro = {
  nominalSystemKwh: 10416, existingDimmingSavingKwh: 1358.608695652174,
  baselineKwh: 9057.391304347826, ledKwh: 8239.2, cloSavingKwh: 1235.88, afterCloKwh: 7003.32,
  powerAidSavingKwh: 2801.328, finalKwh: 4201.992,
  cmsEnabled: true, powerAidEnabled: true, notUpgradedBaselineKwh: 0,
  fixedAnnualOpex: 180, powerAidCustomerFee: 381, totalAnnualOpex: 561,
};
const approx = (a,b) => assert.ok(Math.abs(a-b)<1e-6, a+" != "+b);
test("existing dimming is excluded from new savings and precedes CLO/adaptive", () => {
  const m = energyBreakdown(molinaro);
  assert.ok(m.reconciled);
  approx(m.baseline, molinaro.nominalSystemKwh-molinaro.existingDimmingSavingKwh);
  approx(m.total, m.baseline-m.final);
  approx(m.stack.reduce((s,x)=>s+x.value,0),m.baseline);
  assert.deepEqual(m.components.map(x=>x.key), ["led","clo","adaptive"]);
  assert.ok(m.rows.findIndex(x=>x.key==="existing") < m.rows.findIndex(x=>x.key==="clo"));
  assert.ok(m.rows.findIndex(x=>x.key==="existing") < m.rows.findIndex(x=>x.key==="adaptive"));
  assert.equal(annualServiceFeeBreakdown(molinaro).total,561);
});
test("LED-only, partial replacement, zero baseline, hybrid and negative LED are not misrepresented", () => {
  const base = {nominalSystemKwh:1000,existingDimmingSavingKwh:100,baselineKwh:900,
    ledKwh:700,cloSavingKwh:0,afterCloKwh:700,powerAidSavingKwh:0,finalKwh:700,notUpgradedBaselineKwh:300};
  let m=energyBreakdown(base);
  assert.ok(m.reconciled);assert.equal(m.total,200);assert.deepEqual(m.components.map(x=>x.key),["led"]);
  assert.equal(m.rows.find(x=>x.key==="unchanged").value,300);
  m=energyBreakdown({...base,hybridSolarSavingKwh:50,finalKwh:650});
  assert.ok(m.reconciled);assert.equal(m.total,250);assert.ok(m.rows.some(x=>x.key==="gridResidual"));
  m=energyBreakdown({...base,ledKwh:1000,afterCloKwh:1000,powerAidSavingKwh:300,finalKwh:700,powerAidEnabled:true});
  assert.ok(m.reconciled);assert.ok(m.negative);assert.equal(m.components[0].value,-100);assert.equal(m.total,200);
  m=energyBreakdown({...base,nominalSystemKwh:0,existingDimmingSavingKwh:0,baselineKwh:0,ledKwh:0,afterCloKwh:0,finalKwh:0});
  assert.ok(m.reconciled);assert.equal(m.percent(0),null);
  assert.equal(energyBreakdown({...base,finalKwh:699}).reconciled,false);
  assert.equal(energyBreakdown({}).available,false);
  assert.equal(annualServiceFeeBreakdown({...molinaro,totalAnnualOpex:300}),null);
});
test("new PDF section renders in all four report languages, one page, without changing original page", () => {
  const Pdf=typeof jsPDF==="function"?jsPDF:jsPDF.jsPDF;
  for(const lang of ["it","en","es","da"]){
    const doc=new Pdf({unit:"mm",format:"a4"});
    doc.text("Existing page",14,20);
    const project={language:lang,assumptions:{energyPrice:0.34},project:{currency:"EUR"}};
    appendCustomerEnergyPage(doc,project,molinaro);
    assert.equal(doc.getNumberOfPages(),2,lang);
    const output=doc.output();
    assert.ok(output.includes("Existing page"));
    assert.ok(output.includes("Adaptive Dimming"));
    assert.ok(energySummaryText(molinaro,lang).includes(energyLabels(lang).unit));
  }
});
test("all customer report entry points use the shared energy breakdown", () => {
  const read = path => readFileSync(new URL("../src/"+path,import.meta.url),"utf8");
  assert.match(read("preliminaryProposalV2.js"),/energySummaryText\(calculated, lang\)/);
  assert.match(read("proposalFinalVisualPages.js"),/appendCustomerEnergyPage\(doc, project, calculated\)/);
  assert.match(read("report.js"),/appendCustomerEnergyPage\(doc, project, result\)/);
  assert.match(read("App.jsx"),/<CustomerEnergyBreakdown project=\{p\} result=\{r\}/);
});

test("technology legend and KPI labels follow the active energy scenario and locale", () => {
  const m = energyBreakdown(molinaro);
  for (const lang of ["it","en","da","es"]) {
    const p = energyChartPresentation(m,lang);
    assert.deepEqual(p.legend.map(s=>s.key),["existing","residual","led","clo","adaptive"]);
    assert.equal(p.legend[0].percent,null); // prior dimming is not a new saving
    approx(p.legend.slice(1).reduce((sum,s)=>sum+s.percent,0),100);
    assert.equal(p.kpis.length,4);
    approx(p.kpis[3].value,m.total/m.baseline*100);
    assert.ok(p.kpis[3].percentage);
    assert.equal(p.bars[2].label,energyChartLabels(lang).composition);
    assert.equal(p.label("adaptive"),"Adaptive Dimming");
    assert.equal(p.label("clo"),"CLO");
  }
  const led = energyBreakdown({...molinaro,cmsEnabled:false,powerAidEnabled:false,cloSavingKwh:0,afterCloKwh:molinaro.ledKwh,powerAidSavingKwh:0,finalKwh:molinaro.ledKwh});
  assert.deepEqual(energyChartPresentation(led,"it").legend.map(s=>s.key),["existing","residual","led"]);
  const hybrid = energyBreakdown({...molinaro,hybridSolarSavingKwh:500,finalKwh:molinaro.finalKwh-500});
  const h=energyChartPresentation(hybrid,"it");
  assert.ok(h.legend.some(s=>s.key==="hybrid"));
  assert.equal(h.kpis[3].label,energyChartLabels("it").gridReduction);
  const mismatch = energyBreakdown({...molinaro,finalKwh:1});
  assert.deepEqual(energyChartPresentation(mismatch,"it").legend.map(s=>s.key),["residual"]);
});
test("PDF renders visible technology legend, fourth KPI and prior dimming on one energy page in every locale", () => {
  const Pdf=typeof jsPDF==="function"?jsPDF:jsPDF.jsPDF;
  for(const lang of ["it","en","es","da"]){
    const doc=new Pdf({unit:"mm",format:"a4"});
    const project={language:lang,assumptions:{energyPrice:0.34},project:{currency:"EUR"}};
    appendCustomerEnergyPage(doc,project,{...molinaro,hybridSolarSavingKwh:500,finalKwh:molinaro.finalKwh-500,notUpgradedBaselineKwh:100});
    assert.equal(doc.getNumberOfPages(),2,lang);
    const output=doc.output();
    assert.ok(output.includes("Adaptive Dimming: "),lang);
    assert.ok(output.includes("CLO: "),lang);
    assert.ok(output.includes("LED: "),lang);
    assert.ok(output.includes("Hybrid Solar: "),lang);
  }
});
