import { customerCashLabels } from "../src/customerCashPresentation.js";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const proposal = fs.readFileSync(new URL("../src/preliminaryProposalV2.js", import.meta.url), "utf8");
const capexPage = fs.readFileSync(new URL("../src/capexProposalPage.js", import.meta.url), "utf8");
const cashPage = fs.readFileSync(new URL("../src/proposalFinalVisualPages.js", import.meta.url), "utf8");
const vatCard = fs.readFileSync(new URL("../src/VatSettings.jsx", import.meta.url), "utf8");
const vatLabels = fs.readFileSync(new URL("../src/vatCopy.js", import.meta.url), "utf8");

test("LaaS proposal uses all-inclusive payment semantics and non-indexed TCV wording", () => {
  assert.match(proposal, /Canone annuale LaaS \/ Noleggio tutto incluso/);
  assert.match(proposal, /Canone mensile LaaS \/ Noleggio tutto incluso/);
  assert.match(proposal, /isLaaS \? cashLabels\.annualLaaS/);
  assert.match(proposal, /cashLabels\.monthlyLaaS/);
  assert.equal(customerCashLabels("it").annualLaaS, "Canone annuale LaaS / Noleggio tutto incluso");
  assert.match(proposal, /customerCashBasis\(project, calculated\)/);
  assert.match(proposal, /Calcolo beneficio netto/);
  assert.match(proposal, /OPEX servizi \/ mese \(incluso nel canone\)/);
  assert.doesNotMatch(proposal, /TCV \$\{contractYears\} anni, indicizzato/);
});

test("official CAPEX reconciliation is disclosed as a difference, not a standalone commercial cost", () => {
  assert.match(capexPage, /Non è una voce autonoma/);
  assert.match(capexPage, /CAPEX ufficiale/);
});

test("survey and geolocation are explicitly post-award or separately commissioned", () => {
  assert.match(proposal, /Dopo l'aggiudicazione, o con incarico separato/);
  assert.match(proposal, /Il relativo costo non è incluso nel CAPEX/);
});

test("zero-Hybrid CAPEX page switches to LED-only wording", () => {
  assert.match(capexPage, /section\(luminaireMixSummary\(detail, lang\), top \+ 11\)/);
  assert.match(capexPage, /luminaireMixSummary/);
  assert.doesNotMatch(capexPage, /apparecchi LED standard|standard LED luminaires/);
});

test("LaaS cash-flow labels canone and included OPEX explicitly", () => {
  assert.match(cashPage, /isLaaS \? \(it \? "Canone" : "Lease payment"\)/);
  assert.match(cashPage, /cashMetrics\.recoverablePercent === 100 \? cashLabels\.net : cashLabels\.effective/);
  assert.match(cashPage, /OPEX servizi \(incluso\)/);
});

test("VAT card is deal-type aware", () => {
  assert.match(vatCard, /dealType === "noleggio_operativo"/);
  assert.match(vatCard, /t\("monthlyGross"\)/);
  assert.match(vatCard, /t\("monthlyFinancing"\)/);
  assert.match(vatLabels, /Canone mensile lordo cliente/);
  assert.match(vatLabels, /Rata mensile finanziamento CAPEX/);
});
