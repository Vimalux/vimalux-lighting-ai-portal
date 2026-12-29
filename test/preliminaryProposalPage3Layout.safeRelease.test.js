import test from "node:test";
import assert from "node:assert/strict";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { defaultProject } from "../src/model.js";
import { appendCapexProposalPage } from "../src/capexProposalPage.js";
import { keyAssumptionsTableLayout, ASSUMPTION_TABLE_WIDTH_MM } from "../src/proposalPage3Layout.js";
import { readFileSync } from "node:fs";

const renderer = typeof autoTable === "function" ? autoTable : autoTable?.default || autoTable?.autoTable;

const rows = [
  ["Prezzo energia", "0,26 €/kWh"],
  ["Indicizzazione prezzo energia", "2,0% annuo"],
  ["Ore di funzionamento annue", "4.200"],
  ["Periodo di analisi", "11 anni"],
  ["Durata CMS", "11 anni"],
  ["Durata Adaptive Dimming", "11 anni"],
  ["Indicizzazione pagamento cliente", "Rate/CMS secondo contratto; Adaptive Dimming variabile con acconti e conguaglio annuo sui risparmi incrementali verificati (totale previsto per 11 anni; la quota AD non e un canone fisso)."],
  ["Modello commerciale", "Acquisto diretto"],
  ["Garanzia apparecchi", "10 anni"],
  ["Periodo oltre garanzia", "Garanzia apparecchi: 10 anni; contratto: 11 anni. Gli anni restanti richiedono copertura economica o condizioni di manutenzione concordate."],
  ["Manutenzione - ipotesi", "Costo storico 25 EUR/PL/anno; costo stimato dopo intervento 5 EUR/PL/anno. Da verificare con il gestore sulla base dei dati di manutenzione."],
];

function sampleDoc() {
  const doc = new jsPDF({unit:"mm",format:"a4"});
  renderer(doc,{
    startY:24,
    head:[["Parametro","Valore"]],
    body:rows,
    theme:"grid",
    margin:{left:14,right:14,bottom:18},
    rowPageBreak:"avoid",
    ...keyAssumptionsTableLayout(),
  });
  return doc;
}

test("Assumptions text is left-aligned, readable, and has room for long commercial notes",()=>{
  const opt=keyAssumptionsTableLayout();
  assert.equal(ASSUMPTION_TABLE_WIDTH_MM,182);
  assert.equal(opt.columnStyles[0].cellWidth,61);
  assert.equal(opt.columnStyles[1].cellWidth,121);
  assert.equal(opt.columnStyles[1].halign,"left");
  assert.ok(opt.styles.fontSize >= 8);
  assert.equal(opt.styles.overflow,"linebreak");
  const doc=sampleDoc();
  assert.equal(doc.getNumberOfPages(),1);
  assert.ok(doc.lastAutoTable.finalY < 130,"the CAPEX appendix must still fit on the same page");
  assert.ok(doc.lastAutoTable.body[6].cells[1].text.length >= 2,"long service clause must wrap in value column");
  const widths=doc.lastAutoTable.columns.map(c=>c.width);
  assert.ok(Math.abs(widths[0]-61)<.01 && Math.abs(widths[1]-121)<.01);
});

test("Page-3 assumptions + CAPEX share one page for 45-luminaire-sized proposals",()=>{
  const doc=sampleDoc();
  doc.__vimaluxProposalAssumptionsPage=doc.getNumberOfPages();
  doc.__vimaluxProposalAssumptionsEndY=doc.lastAutoTable.finalY;
  const p=defaultProject({applyStoredDefaults:false});
  appendCapexProposalPage(doc,p,{lang:"it"});
  assert.equal(doc.getNumberOfPages(),1,"avoid wasting a separate CAPEX page");
  assert.ok(doc.lastAutoTable.finalY < 274);
});

test("Crowded projects use page breaks instead of overlapping the footer",()=>{
  const doc=new jsPDF({unit:"mm",format:"a4"});
  doc.__vimaluxProposalAssumptionsPage=1;
  doc.__vimaluxProposalAssumptionsEndY=165;
  appendCapexProposalPage(doc,defaultProject({applyStoredDefaults:false}),{lang:"it"});
  assert.ok(doc.getNumberOfPages() >= 2);
});

test("CAPEX has only one category subtitle; finance and energy logic are untouched",()=>{
  const cap=readFileSync(new URL("../src/capexProposalPage.js",import.meta.url),"utf8");
  const proposal=readFileSync(new URL("../src/preliminaryProposalV2.js",import.meta.url),"utf8");
  assert.match(cap,/section\(luminaireMixSummary\(detail, lang\), top \+ 11\)/);
  assert.doesNotMatch(cap,/section\(luminaireSectionTitle/);
  assert.doesNotMatch(cap,/doc\.text\(luminaireSummary/);
  assert.match(proposal,/keyAssumptionsTableLayout\(\)/);
});
