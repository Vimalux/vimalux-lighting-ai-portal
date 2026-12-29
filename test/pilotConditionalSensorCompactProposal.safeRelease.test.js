import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { jsPDF } from "jspdf";
import { defaultProject, migrateProject } from "../src/model.js";
import { calculateBusinessCase } from "../src/calculations.js";
import { proposalSolutionScope } from "../src/proposalSolutionScope.js";
import { appendCapexProposalPage } from "../src/capexProposalPage.js";

function project(trafficSensorFree=false) {
  const p=defaultProject({applyStoredDefaults:false});
  p.language="it";
  p.solution.powerAidEnabled=true;
  p.solution.cmsPortfolioPricingReferenceLuminaires=20000;
  p.solution.freePilotTrafficSensor=trafficSensorFree;
  return p;
}

test("a free traffic sensor is NEVER a general PowerAiD or 20k-volume offer",()=>{
  const fresh=defaultProject({applyStoredDefaults:false});
  assert.equal(fresh.solution.freePilotTrafficSensor,false);
  const scope=proposalSolutionScope(calculateBusinessCase(project(false),{publish:false}),{},"it");
  assert.ok(scope.pilotRows.some(([name])=>name.includes("Canone CMS")));
  assert.ok(scope.pilotRows.every(([name])=>!name.toLowerCase().includes("sensore traffico")));
  const unrelated=migrateProject({...project(false),solution:{...project(false).solution,powerAidEnabled:true}});
  assert.equal(unrelated.solution.freePilotTrafficSensor,false);
});

test("Molinaro-only free-sensor flag survives persistence and prints only where true",()=>{
  const p=project(true);
  const migrated=migrateProject(p);
  assert.equal(migrated.solution.freePilotTrafficSensor,true);
  const result=calculateBusinessCase(migrated,{publish:false});
  assert.equal(result.proposalPilot.trafficSensorFree,true);
  const pilot=proposalSolutionScope(result,{},"it");
  const sensor=pilot.pilotRows.filter(([key])=>key.includes("Sensore traffico"));
  assert.equal(sensor.length,1);
  assert.match(sensor[0][0],/solo questo test/);
  assert.match(sensor[0][1],/solo per il presente progetto pilota/);
  assert.match(sensor[0][1],/Nessuna estensione automatica/);
  p.solution.freePilotTrafficSensor=false;
  assert.ok(proposalSolutionScope(calculateBusinessCase(p,{publish:false}),{},"it").pilotRows.every(([key])=>!key.includes("Sensore traffico")));
});

test("scope uses one informative Adaptive Dimming row and marks 20 percent as an advance",()=>{
  const source=readFileSync(new URL("../src/preliminaryProposalV2.js",import.meta.url),"utf8");
  assert.match(source,/scope\.adaptiveNoteRows\?\.\[0\]/);
  assert.doesNotMatch(source,/\.\.\.scope\.adaptiveNoteRows,/);
  assert.match(source,/Acconto prudenziale iniziale stimato al/);
  assert.match(source,/quota definitiva verra concordata nel contratto/);
  assert.match(source,/Pagamenti complessivi previsti/);
  assert.match(source,/Manutenzione - ipotesi/);
  assert.match(source,/doc\.__vimaluxProposalAssumptionsEndY/);
  const app=readFileSync(new URL("../src/App.jsx",import.meta.url),"utf8");
  assert.match(app,/data-testid="project-specific-pilot-sensor"/);
  assert.match(app,/update\(\["solution","freePilotTrafficSensor"\],v\)/);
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

test("a crowded assumptions page must not be overwritten by CAPEX",()=>{
  const doc=new jsPDF({unit:"mm",format:"a4"});
  doc.__vimaluxProposalAssumptionsPage=1;
  doc.__vimaluxProposalAssumptionsEndY=165;
  appendCapexProposalPage(doc,project(false),{lang:"it"});
  assert.ok(doc.getNumberOfPages()>=2);
});
