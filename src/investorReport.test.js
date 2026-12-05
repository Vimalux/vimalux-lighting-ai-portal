import test from "node:test";
import assert from "node:assert/strict";
import { createInvestorPdf } from "./investorReport.js";
import { calculateBusinessCase } from "./calculations.js";
import { defaultProject } from "./model.js";
import { investorReportModel } from "./investorReportModel.js";
test("PDF renders all supported languages without leaking private project fields", () => {
  for (const language of ["da", "it", "en", "es"]) {
    const project = { language, project: { name: "Project", businessCaseId: "QA-REPORT", currency: "EUR" }, customer: { name: "Customer" }, assumptions: { interestRate: 0 }, privateMarker: "DO_NOT_EXPORT_INTERNAL" };
    const pdf = createInvestorPdf(project, { dealType: "finance", totalCapex: 1200, financingYears: 1, financingMonthlyPayment: 100, netProjectProfit: "DO_NOT_EXPORT_PROFIT" });
    const text = pdf.output();
    assert.equal(pdf.getNumberOfPages(), 3);
    assert.ok(text.includes("QA-REPORT"));
    assert.ok(!text.includes("DO_NOT_EXPORT"));
    assert.ok(text.includes("MOIC"));
    assert.ok(!text.includes("DSCR"));
    assert.ok(!text.includes("Not calculated"));
    assert.ok(!text.includes("Non calcolato"));
  }
});
test("investor schedule reconciles with the existing calculation engine and leaves input unchanged", () => {
  const project = defaultProject();
  project.assumptions.dealType = "finance";
  project.assumptions.interestRate = 11;
  project.assumptions.financingPeriod = 10;
  const before = JSON.stringify(project);
  const result = calculateBusinessCase(project);
  const report = investorReportModel(project, result);
  assert.ok(Math.abs(report.totalReceipts - result.financingAnnualPayment * result.financingYears) < .001);
  assert.equal(JSON.stringify(project), before);
});
