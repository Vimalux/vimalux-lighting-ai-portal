import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { jsPDF } from "jspdf";
import { defaultProject, migrateProject } from "../src/model.js";
import { calculateBusinessCase } from "../src/calculations.js";
import { proposalSolutionScope } from "../src/proposalSolutionScope.js";
import { appendCapexProposalPage } from "../src/capexProposalPage.js";
import { buildCustomerCapexRows } from "../src/reportPresentation.js";
import { buildItemizedProposalCapexRows } from "../src/customerCapexDetail.js";
import { updateAdminAdditionalCostField } from "../src/additionalCosts.js";

const freeSensor = {
  id: "molinaro-zero-sensor",
  description: "Sensore traffico PowerAiD - gratuito solo per questo pilota; posa/connettivita escluse",
  category: "materiale", costType: "capex",
  quantity: 1, unit: "pz", unitCost: 150, unitSalesPrice: 0,
  unitSalesPriceManual: true, note: "Costo interno di esempio; da verificare",
};
function project(withSensor = false) {
  const p = defaultProject({ applyStoredDefaults: false });
  p.solution.powerAidEnabled = true;
  p.solution.cmsPortfolioPricingReferenceLuminaires = 20000;
  if (withSensor) p.additionalCosts = [...p.additionalCosts, { ...freeSensor }];
  return p;
}

test("No free sensor is injected from PowerAiD, volume pricing or historical pilot flags", () => {
  const p = project(false);
  p.solution.freePilotTrafficSensor = true; // legacy stored flag: intentionally ignored
  assert.equal(defaultProject({applyStoredDefaults:false}).solution.freePilotTrafficSensor, undefined);
  const r = calculateBusinessCase(migrateProject(p), {publish:false});
  assert.equal(r.proposalPilot.trafficSensorFree, undefined);
  assert.ok(proposalSolutionScope(r,{},"it").pilotRows.every(([name])=>!name.includes("Sensore traffico")));
  assert.ok(buildItemizedProposalCapexRows(p,r,"it").rows.every(([label])=>!label.includes("Sensore traffico")));
});

test("An explicit project CAPEX item priced EUR 0 is visible without changing customer CAPEX", () => {
  const p=project(true);
  const r=calculateBusinessCase(p,{publish:false});
  const itemized=buildItemizedProposalCapexRows(p,r,"it");
  assert.ok(itemized.reconciles);
  const lampRows=itemized.rows.filter(([label])=>label.includes("W nom."));
  assert.ok(lampRows.length>=1,"LED product rows must be visible in the main proposal");
  const free=itemized.rows.filter(([label])=>label.startsWith("Sensore traffico PowerAiD"));
  assert.equal(free.length,1);
  assert.equal(free[0][1],"1");
  assert.equal(free[0][3],"0 €");
  assert.equal(free[0][4],"0 €");
  const base=calculateBusinessCase(project(false),{publish:false});
  assert.equal(r.totalCapex,base.totalCapex);
  assert.ok(itemized.rows.some(([label])=>label==="CAPEX totale"));
  assert.equal(itemized.reconciledTotal,r.totalCapex);
  assert.equal(proposalSolutionScope(r,{},"it").pilotRows.some(([key])=>key.includes("Sensore")),false);
});

test("Zero-price project item survives generic project-cost reporting and internal cost edits",()=>{
  const p=project(true);
  const r=calculateBusinessCase(p,{publish:false});
  const table=buildCustomerCapexRows(p,r.totalCapex,"it",r.additionalCapexSales);
  assert.ok(table.rows.some(([label,, ,unit,total])=>label.startsWith("Sensore traffico")&&unit==="0 €"&&total==="0 €"));
  const edited=updateAdminAdditionalCostField({...freeSensor},"unitCost",200);
  assert.equal(edited.unitSalesPrice,0);
  const manuallyFree=updateAdminAdditionalCostField({ ...freeSensor, unitSalesPriceManual:false, unitCost:200, unitSalesPrice:200},"unitSalesPrice",0);
  assert.equal(manuallyFree.unitSalesPriceManual,true);
  assert.equal(updateAdminAdditionalCostField(manuallyFree,"unitCost",250).unitSalesPrice,0);
});

test("Free sensor toggle is absent; the main preliminary CAPEX section uses itemized lamps",()=>{
  const app=readFileSync(new URL("../src/App.jsx",import.meta.url),"utf8");
  const pdf=readFileSync(new URL("../src/preliminaryProposalV2.js",import.meta.url),"utf8");
  assert.doesNotMatch(app,/data-testid="project-specific-pilot-sensor"/);
  assert.equal(app.includes('update(["solution","freePilotTrafficSensor"]'),false);
  assert.match(pdf,/buildItemizedProposalCapexRows/);
  assert.match(pdf,/body: investmentRows/);
  assert.match(pdf,/Acconto prudenziale iniziale stimato al/);
  assert.ok(pdf.includes("doc.__vimaluxProposalAssumptionsEndY"));
});

test("CAPEX tables reuse a short assumptions page instead of creating a mostly empty extra page",()=>{
  const p=project(false);
  p.solution.powerAidEnabled=false;
  const doc=new jsPDF({unit:"mm",format:"a4"});
  doc.__vimaluxProposalAssumptionsPage=1;
  doc.__vimaluxProposalAssumptionsEndY=88;
  appendCapexProposalPage(doc,p,{lang:"it"});
  assert.equal(doc.getNumberOfPages(),1);
  assert.ok(doc.lastAutoTable?.finalY<272);
});

test("A crowded assumptions page must not be overwritten by CAPEX",()=>{
  const doc=new jsPDF({unit:"mm",format:"a4"});
  doc.__vimaluxProposalAssumptionsPage=1;
  doc.__vimaluxProposalAssumptionsEndY=165;
  appendCapexProposalPage(doc,project(false),{lang:"it"});
  assert.ok(doc.getNumberOfPages()>=2);
});
