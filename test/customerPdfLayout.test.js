import test from "node:test";
import assert from "node:assert/strict";
import {defaultProject} from "../src/model.js";
import {calculateBusinessCase} from "../src/calculations.js";
import {generateCustomerPdf} from "../src/report.js";

function fixture(lang, dealType="finance") {
  const p=defaultProject({applyStoredDefaults:false});
  p.language=lang;
  Object.assign(p.customer,{name:"LAYOUT REGRESSION",province:"Benevento",region:"Campania",contact:"Test",email:"test@example.invalid",telephone:"1234567",customerType:"esco_company"});
  Object.assign(p.project,{name:"Layout regression - long product portfolio",consultant:"Test",businessCaseId:"BC-LAYOUT"});
  Object.assign(p.assumptions,{dealType,financingModel:dealType,financingPeriod:7,financingYears:7,serviceAgreementPeriod:11,contractYears:11,analysisPeriod:11,powerAidServicePeriod:11,vatRecoverability:"deductible",vatRecoverablePercent:100,energyPrice:.34});
  p.solution.powerAidEnabled=true;
  const original=p.catalogue.led[0];
  const base=p.groups[0];
  p.groups=Array.from({length:15},(_,i)=>{
    const product={...original,id:"layout-led-"+i,name:"MANTA-LAYOUT-TEST-PRODUCT-"+String(i).padStart(3,"0"),wattage:20+i*5};
    p.catalogue.led.push(product);
    return {...base,id:"layout-group-"+i,name:"Group "+i,quantity:60,technology:"LED",existingWattage:45+i*10,proposedProductId:product.id,existingDimmingProfile:"fixed",existingDimmingPercent:13,upgradeSelected:true};
  });
  return p;
}
for(const lang of ["it","en","da","es"]){
  test("long financed report flows without sparse continuation pages: "+lang,()=>{
    const p=fixture(lang);
    const r=calculateBusinessCase(p,{publish:false});
    const snapshot=JSON.stringify(r);
    const doc=generateCustomerPdf(p,r,{save:false});
    assert.ok(doc.getNumberOfPages()<=6,"page count "+doc.getNumberOfPages());
    assert.equal(JSON.stringify(r),snapshot);
    const pages=doc.internal.pages.slice(1).map(page=>page.join("\n"));
    assert.ok(pages.every(page=>page.includes("BC-LAYOUT")));
    assert.ok(pages.some(page=>page.includes("Adaptive Dimming: ")));
    assert.ok(pages.every(page=>(page.match(/ Tj/g)||[]).length>=12),"unexpected sparse page");
    assert.ok(doc.output().includes("MANTA-LAYOUT-TEST-PRODUCT-014"));
  });
}
test("cash report does not display a financing term and retains energy breakdown",()=>{
  const p=fixture("it","cash");
  const r=calculateBusinessCase(p,{publish:false});
  const doc=generateCustomerPdf(p,r,{save:false});
  const output=doc.output();
  assert.ok(!output.includes("Periodo di finanziamento"));
  assert.ok(output.includes("Adaptive Dimming: "));
});
