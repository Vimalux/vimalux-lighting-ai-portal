import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { jsPDF } from "jspdf";
import { defaultProject } from "../src/model.js";
import { appendCapexProposalPage, luminaireMixSummary } from "../src/capexProposalPage.js";

test("customer copy never calls LED products 'standard' and classifies Hybrid correctly", () => {
  assert.equal(luminaireMixSummary({totalLuminaireQuantity:45,hybridLuminaireQuantity:0}, "it"),"45 apparecchi LED");
  assert.equal(luminaireMixSummary({totalLuminaireQuantity:34,hybridLuminaireQuantity:34}, "it"),"34 apparecchi Hybrid");
  assert.equal(luminaireMixSummary({totalLuminaireQuantity:45,hybridLuminaireQuantity:34}, "it"),"45 apparecchi (11 LED, 34 Hybrid)");
  assert.equal(luminaireMixSummary({totalLuminaireQuantity:45,hybridLuminaireQuantity:34}, "en"),"45 luminaires (11 LED, 34 Hybrid)");
  assert.equal(luminaireMixSummary({totalLuminaireQuantity:45,hybridLuminaireQuantity:0}, "en"),"45 LED luminaires");
});

test("customer PDF does not explain confidential internal price, margin or procurement exclusions", () => {
  const src=readFileSync(new URL("../src/capexProposalPage.js",import.meta.url),"utf8");
  assert.doesNotMatch(src,/Il dettaglio riporta esclusivamente/);
  assert.doesNotMatch(src,/Costi interni, margini e prezzi di acquisto/);
  assert.doesNotMatch(src,/Internal costs, margins and purchase prices/);
  assert.doesNotMatch(src,/LED standard|standard LED|standard LED luminaires/i);
  const doc = new jsPDF({unit:"mm",format:"a4"});
  const textCalls=[];
  const original=doc.text.bind(doc);
  doc.text=(value,...args)=>{ textCalls.push(String(value)); return original(value,...args); };
  appendCapexProposalPage(doc,defaultProject({applyStoredDefaults:false}),{lang:"it"});
  const customerText=textCalls.join(" ");
  assert.doesNotMatch(customerText,/Costi interni|prezzi di acquisto|LED standard/i);
});

test("contract period is interpolated, not printed as raw literal placeholder", () => {
  const src=readFileSync(new URL("../src/preliminaryProposalV2.js",import.meta.url),"utf8");
  assert.ok(src.includes("totale previsto per ${contractYears} anni"));
  assert.ok(src.includes("`Rate/CMS secondo contratto;"));
  assert.ok(!src.includes("totale ${contractYears} anni previsto"));
});
