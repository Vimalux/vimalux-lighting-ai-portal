import { formatNumber } from "../src/i18n.js";
import { readFile } from "node:fs/promises";
import { calculateBusinessCase } from "../src/calculations.js";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { defaultProject, BASE_ASSUMPTIONS } from "../src/model.js";
import { buildBusinessCaseSnapshot } from "../src/businessCaseSync.js";

const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const origin = process.env.TEST_ORIGIN || "http://127.0.0.1:4173";
const stage = "https://jjmfvxbfljixdqyibeza.supabase.co";
const userId = "11111111-1111-4111-8111-111111111111";
const caseId = "22222222-2222-4222-8222-222222222222";
const crmId = "33333333-3333-4333-8333-333333333333";
const user = { id: userId, aud:"authenticated", role:"authenticated", email:"synthetic-agent@example.invalid", app_metadata:{provider:"email"}, user_metadata:{}, created_at:"2026-01-01T00:00:00Z", email_confirmed_at:"2026-01-01T00:00:00Z" };
const expires = Math.floor(Date.now()/1000)+3600;
const enc = value => Buffer.from(JSON.stringify(value)).toString("base64url");
const session = { access_token:enc({alg:"HS256",typ:"JWT"})+"."+enc({sub:userId,aud:"authenticated",role:"authenticated",exp:expires,iat:expires-3600})+".c3ludGhldGlj", refresh_token:"synthetic-only", token_type:"bearer", expires_at:expires, expires_in:3600, user };
const project=defaultProject({applyStoredDefaults:false});
project.id=caseId; project.language="it"; project.name="Synthetic release regression";
project.customer.name="Synthetic municipality"; project.project.name=project.name; project.project.businessCaseId="BC-REGRESSION";
project.crm={...project.crm,opportunityId:crmId,uniqueProjectId:crmId,businessCaseRecordId:caseId,agentId:userId,agentAccessMode:"owner"};
project.assumptions={...project.assumptions,dealType:"finance",financingModel:"finance",financingPeriod:10,financingYears:10,serviceAgreementPeriod:10,contractYears:10,analysisPeriod:10,powerAidServicePeriod:10,energyPrice:.35};
project.solution.powerAidEnabled=true; project.groups[0].existingWattage=150;
Object.assign(project.groups[0], {existingDimmingProfile:"fixed", existingDimmingMethod:"profile", existingFullPowerHours:6.5, existingReducedHours:5, existingReducedLoadPercent:70});
let row={id:caseId,business_case_code:"BC-REGRESSION",crm_opportunity_id:crmId,project_lineage_id:"synthetic",crm_fields:{customer:project.customer.name,project:project.name,stage:"lead",probability:25,assigned_to_user_id:userId,agent_access_mode:"owner"},intelligence_data:project,source_payload:{},result_summary:buildBusinessCaseSnapshot(project),sync_source:"intelligence",sync_version:1,last_synced_at:project.updatedAt};
let saveCount=0;
let approval=false;
const unexpected=[];
const browser=await chromium.launch({headless:true});
try {
  const context=await browser.newContext();
  await context.addInitScript(({session})=>{
    if(!localStorage.getItem("sb-jjmfvxbfljixdqyibeza-auth-token"))localStorage.setItem("sb-jjmfvxbfljixdqyibeza-auth-token",JSON.stringify(session));
  },{session});
  await context.route("**/*",async route=>{
    const req=route.request(), url=new URL(req.url());
    if(url.origin===origin)return route.continue();
    if(url.origin!==stage){unexpected.push(url.origin+url.pathname);return route.abort();}
    const headers={"access-control-allow-origin":"*","access-control-allow-methods":"GET,POST,PATCH,OPTIONS","access-control-allow-headers":req.headers()["access-control-request-headers"]||"*","content-type":"application/json"};
    if(req.method()==="OPTIONS")return route.fulfill({status:204,headers,body:""});
    const reply=(data,status=200)=>route.fulfill({status,headers,body:JSON.stringify(data)});
    const path=url.pathname;
    if(path==="/auth/v1/user")return reply(user);
    if(path==="/auth/v1/token")return reply(session);
    // Existing platform activity tracking is an intentional audit write, not a scenario save.
    if(path==="/rest/v1/project_activity" && req.method()==="POST"){
      const body=req.postDataJSON();
      for(const entry of Array.isArray(body)?body:[body]){
        assert.equal(entry.user_id,userId);
        assert.equal(entry.project_id,null);
        assert.ok(["login","module_opened"].includes(entry.action),"Unexpected activity action");
        assert.equal(entry.details.module,"intelligence");
        assert.equal(entry.details.source,"vimalux_unified_app");
      }
      return route.fulfill({status:201,headers,body:""});
    }
    if(path==="/rest/v1/profiles")return reply({id:userId,role:"agent",email:user.email,full_name:"Synthetic Agent"});
    if(path==="/rest/v1/intelligence_default_settings")return reply({values:BASE_ASSUMPTIONS,revision:1});
    if(path.endsWith("/rpc/list_business_cases_v2")||path.endsWith("/rpc/get_business_case_v2"))return reply([row]);
    if(path.endsWith("/rpc/list_archived_business_cases_v2"))return reply([]);
    if(path.endsWith("/rpc/get_intelligence_catalogue"))return reply(project.catalogue);
    if(path.endsWith("/rpc/list_business_cases"))return reply([row]);
    if(path.endsWith("/rpc/get_proposal_history"))return reply([]);
    if(path.endsWith("/rpc/publish_intelligence_preliminary_proposal")){
      const body=req.postDataJSON();
      assert.equal(body.case_id,caseId);
      assert.equal(body.quotation_id,"PRE-BC-REGRESSION");
      assert.equal(body.proposal_status,"draft");
      assert.match(body.pdf_reference,/^VIMALUX_PRE_BC-REGRESSION_v1\.pdf$/);
      return reply({success:true});
    }
    if(path.endsWith("/rpc/save_business_case_intelligence")){
      const body=req.postDataJSON();
      assert.equal(body.case_id,caseId);
      assert.equal(body.project_payload.assumptions.interestRate,project.assumptions.interestRate);
      assert.equal(body.project_payload.assumptions.discountRate,project.assumptions.discountRate);
      row={...row,intelligence_data:body.project_payload,result_summary:body.calculated_result,sync_version:row.sync_version+1,last_synced_at:new Date().toISOString()};
      saveCount++; approval=false;
      return reply(row.sync_version);
    }
    if(path.endsWith("/rpc/get_intelligence_commercial_approval"))return reply({approved:approval,syncVersion:row.sync_version,approvalReason:null});
    if(req.method()==="GET")return reply([]);
    unexpected.push(req.method()+" "+path);return reply({message:"Unexpected synthetic endpoint"},400);
  });
  const page=await context.newPage();
  const errors=[];page.on("pageerror",error=>errors.push(error.message));
  const url=view=>origin+"/?staging_auth=1&business_case_id="+caseId+"&view="+view;
  const finance=page.getByLabel("Durata finanziamento (anni)",{exact:true});
  const cms=page.getByLabel("Durata servizi CMS / contratto (anni)",{exact:true});
  const adaptive=page.getByLabel("Durata Adaptive Dimming (anni)",{exact:true});
  const analysis=page.getByLabel("Periodo di analisi (automatico)",{exact:true});
  const waitSave=async predicate=>{
    for(let i=0;i<100;i++){if(predicate(row.intelligence_data.assumptions))break;await page.waitForTimeout(100);}
    assert.ok(predicate(row.intelligence_data.assumptions),"Expected browser autosave payload not received");
    await page.locator('span[class="saved saved"]').waitFor({timeout:15000});
  };
  const change=async(locator,value)=>{await locator.fill(String(value));await locator.press("Tab");};
  await page.goto(url("assumptions"));
  await finance.waitFor({timeout:30000});
  assert.equal(await finance.inputValue(),"10");
  assert.equal(await cms.inputValue(),"10");
  assert.ok(await analysis.isDisabled());
  assert.equal(await page.getByLabel(/tasso di (finanziamento|sconto)/i).count(),0);
  await change(finance,12);await change(cms,15);await change(adaptive,8);
  await waitSave(a=>a.financingPeriod===12&&a.financingYears===12&&a.serviceAgreementPeriod===15&&a.contractYears===15&&a.analysisPeriod===15&&a.powerAidServicePeriod===8);
  assert.equal(await analysis.inputValue(),"15");
  console.log("PASS agent period edits, derived aliases, protected rates, autosave");
  await page.reload();await finance.waitFor({timeout:30000});
  assert.equal(await finance.inputValue(),"12");assert.equal(await cms.inputValue(),"15");assert.equal(await adaptive.inputValue(),"8");assert.equal(await analysis.inputValue(),"15");
  console.log("PASS browser reload persists independent terms");
  const count=saveCount;
  await page.getByRole("button",{name:"Apri Scenario Optimizer"}).click();
  assert.equal(await page.locator("[data-readonly-rates]").count(),0);
  await page.getByRole("button",{name:"Simula scenari (senza salvare)"}).click();
  await page.locator("[data-scenario-cashflow]").waitFor({timeout:30000});
  assert.ok(await page.locator("[data-scenario-cashflow] tbody tr").count()>=10);
  await page.waitForTimeout(1100);
  assert.equal(saveCount,count,"Read-only optimizer must not save");
  console.log("PASS Scenario Optimizer displays cashflow without saving or exposing rates");
  await page.goto(url("report"));
  await page.locator("[data-commercial-release]").waitFor({timeout:30000});
  assert.ok(!["approved_by_vimalux","approved_exception"].includes(await page.locator("[data-commercial-release]").getAttribute("data-commercial-release")));
  assert.equal(await page.getByRole("button",{name:"Autorizza offerta definitiva per l'agente"}).count(),0);
  assert.ok(await page.locator(".report-preview").isVisible());
  console.log("PASS Agent customer report and admin-only approval UI");
  const energy=page.locator(".customer-energy-breakdown");
  await energy.waitFor({timeout:30000});
  const calculated=calculateBusinessCase(row.intelligence_data,{publish:false});
  assert.ok(calculated.existingDimmingSavingKwh>0);
  const energyText=await energy.innerText();
  await energy.locator(".energy-chart-legend").waitFor();
  for(const key of ["existing","residual","led","clo","adaptive"]){
    assert.ok(await energy.locator('[data-energy-legend="'+key+'"]').isVisible(),key+" missing in legend");
  }
  assert.equal(await energy.locator(".kpis .kpi").count(),4);
  assert.ok((await energy.locator(".kpis").innerText()).includes("Riduzione energetica"));

  const labels=["Consumo nominale esistente","Dimmerazione esistente (già acquisita)","Consumo attuale di riferimento","Risparmio LED incrementale","Risparmio CLO","Risparmio Adaptive Dimming"];
  for(const label of labels)assert.ok(energyText.includes(label),label+" absent from customer report");
  const actualRows=await energy.locator("tbody tr").allTextContents();
  assert.ok(actualRows.findIndex(x=>x.includes(labels[1]))<actualRows.findIndex(x=>x.includes(labels[4])));
  assert.ok(actualRows.findIndex(x=>x.includes(labels[1]))<actualRows.findIndex(x=>x.includes(labels[5])));
  const formatKwh=v=>formatNumber(v,"it");
  for(const value of [calculated.baselineKwh,calculated.finalKwh,calculated.baselineKwh-calculated.finalKwh])
    assert.ok(energyText.includes(formatKwh(value)),"Customer report missing calculated kWh "+value);
  const verifyPdf=async(button, filenamePattern)=>{
    const [download]=await Promise.all([page.waitForEvent("download",{timeout:30000}),button.click()]);
    assert.match(download.suggestedFilename(),filenamePattern);
    const bytes=await readFile(await download.path());
    const pdf=bytes.toString("latin1");
    assert.ok(pdf.startsWith("%PDF-"));
    assert.ok(pdf.includes("Analisi dei consumi energetici"),"Missing customer energy PDF page");
    assert.ok(pdf.includes("Consumo attuale di riferimento"),"Missing actual baseline in PDF");
    assert.ok(pdf.includes("Risparmio Adaptive Dimming"),"Missing Adaptive Dimming breakdown in PDF");
    assert.ok(pdf.includes("Adaptive Dimming: "),"Missing visible technology legend in PDF");
    assert.ok(pdf.includes("CLO: "),"Missing CLO legend in PDF");
    assert.ok(pdf.includes("LED: "),"Missing LED legend in PDF");
    assert.ok(pdf.includes("Riduzione energetica"),"Missing energy reduction KPI in PDF");
    if(download.suggestedFilename().startsWith("VIMALUX_PRE_")) {
      assert.ok(pdf.includes("Condizioni e limitazioni"),"Missing contractual terms");
      assert.ok(pdf.indexOf("Condizioni e limitazioni") > pdf.indexOf("Cash flow annuale cliente"),"Terms must follow cash flow");
      assert.ok(!pdf.includes("Beneficio Hybrid"),"Inactive Hybrid KPI must be hidden");
      assert.ok(!pdf.includes("Rata CAPEX lorda IVA"),"Misleading gross VAT label");
      assert.ok(!pdf.includes("(-0 "),"Negative zero");
    } else {
      assert.ok(pdf.includes("Confronto a prezzi costanti"),"Study chart must use constant year-one prices");
    }

  };
  await verifyPdf(page.getByRole("button",{name:"Scarica studio preliminare (PDF)",exact:true}),/^VIMALUX_BC-REGRESSION\.pdf$/);
  await verifyPdf(page.locator("#generatePreliminaryProposalBtn"),/^VIMALUX_PRE_BC-REGRESSION_v1\.pdf$/);
  await page.getByText("Bozza preliminare v1 salvata nel CRM.",{exact:false}).waitFor({timeout:10000});
  console.log("PASS Customer energy preview and both PDF download paths; existing dimming precedes CLO/Adaptive Dimming; CRM publication intercepted locally");
  await page.goto(url("assumptions"));await finance.waitFor({timeout:30000});
  await change(finance,10);await change(cms,10);
  await waitSave(a=>a.financingPeriod===10&&a.financingYears===10&&a.serviceAgreementPeriod===10&&a.contractYears===10&&a.analysisPeriod===10);
  assert.equal(await adaptive.inputValue(),"8");
  console.log("PASS Agent returns to 10-year period without removing Adaptive Dimming");
  assert.deepEqual(errors,[],"Browser JavaScript errors");
  assert.deepEqual(unexpected,[],"Unexpected external requests or RPC writes");
} finally { await browser.close(); }
