import test from "node:test";
import assert from "node:assert/strict";
import { financingIrr, investorPaymentTimeline, investorReportModel } from "./investorReportModel.js";
import { investorT } from "./investorReportCopy.js";
const project = { language: "da", project: { name: "QA financing", currency: "EUR", businessCaseId: "QA-INVESTOR" }, customer: { name: "QA financing" }, assumptions: { interestRate: 12, upfrontPayment: 0 }, internalFinancial: { secret: 99 } };
const result = { dealType: "finance", totalCapex: 1200, financingYears: 1, financingMonthlyPayment: 106.61854641400993, totalDirectCosts: 123, netProjectProfit: 999 };
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < .001, `${actual} != ${expected}`);
test("Synthetic financing reconciles independently of customer savings and services", () => {
  const m = investorReportModel(project, result);
  close(m.totalReceipts, 1279.4225569681191); close(m.grossInterest, 79.42255696811912);
  close(m.annual.reduce((s, row) => s + row.principal, 0), m.principal);
  assert.equal(m.annual.at(-1).closing, 0); close(m.effectiveRate, ((1 + .12 / 12) ** 12 - 1) * 100);
  for (const row of m.annual) { close(row.receipts, row.principal + row.interest); close(row.opening - row.principal, row.closing); }
  assert.ok(!JSON.stringify(m).includes("secret")); assert.equal(m.netProjectProfit, undefined); assert.equal(m.totalDirectCosts, undefined);
});
test("zero interest and upfront payment reduce principal without inventing yield", () => {
  const m = investorReportModel({ ...project, assumptions: { interestRate: 0, upfrontPayment: 200 } }, { dealType: "finance", totalCapex: 1400, financingYears: 1, financingMonthlyPayment: 100 });
  assert.equal(m.principal, 1200); assert.equal(m.grossInterest, 0); assert.equal(m.effectiveRate, 0);
});
test("reject bundled rentals, inconsistent payments and invalid inputs", () => {
  for (const patch of [{ dealType: "cash" }, { dealType: "noleggio_operativo" }, { financingMonthlyPayment: 1 }, { totalCapex: NaN }, { financingYears: 1.5 }]) assert.throws(() => investorReportModel(project, { ...result, ...patch }));
});
test("all report labels are supplied in the four supported languages", () => {
  for (const lang of ["da", "it", "en", "es"]) for (const value of Object.values(investorT(lang))) assert.ok(typeof value === "string" && value.length);
});
test("ROI, MOIC and annual IRR use only investor financing cashflows", () => {
  const m = investorReportModel(project, result);
  close(m.grossRoi, 79.42255696811912 / 1200 * 100);
  close(m.moic, 1279.4225569681191 / 1200);
  close(m.grossIrr, m.effectiveRate);
  assert.equal(m.netIrr, undefined); assert.equal(m.netProfit, undefined); assert.equal(m.dscr, undefined);
  const delayed = m.scenarios.find(row => row.key === "delay");
  close(delayed.grossProfit, m.grossInterest); close(delayed.moic, m.moic);
  assert.ok(delayed.grossIrr < m.grossIrr);
  const loss = m.scenarios.find(row => row.key === "loss");
  close(loss.moic, m.moic * .95); close(loss.grossProfit, m.totalReceipts * .95 - m.principal);
  assert.ok(loss.grossIrr < m.grossIrr);
});
test("monthly investor receipts and delayed charts reconcile without annual payment assumptions", () => {
  const m = investorReportModel(project, { ...result, totalAnnualOpex: 120 });
  assert.equal(m.monthly.length, 12); assert.equal(m.monthlyService, 10);
  close(m.monthly.reduce((sum, row) => sum + row.receipt, 0), m.totalReceipts);
  close(m.monthly.reduce((sum, row) => sum + row.principal, 0), m.principal);
  const base = investorPaymentTimeline(m, 0, m.months + 6);
  for (const delay of [3, 6]) {
    const shifted = investorPaymentTimeline(m, delay, m.months + 6);
    for (let month = 1; month <= delay; month++) assert.equal(shifted.points[month].receipt, 0);
    for (const row of m.monthly) close(shifted.points[row.month + delay].receipt, row.receipt);
    close(shifted.points.at(-1).cumulativeNet, m.grossInterest);
    assert.equal(shifted.recoveryMonth, base.recoveryMonth + delay);
    assert.equal(shifted.points.filter(row => row.receipt > 0).length, m.months);
  }
  assert.throws(() => investorPaymentTimeline(m, -1));
  assert.throws(() => investorPaymentTimeline(m, 6, 12));
});
test("IRR solves dated monthly receipt timing and supports negative returns", () => {
  const rate = financingIrr(1000, [1100], 11);
  close(rate, 10); // One payment after 12 months.
  close(financingIrr(1000, [900], 11), -10);
  close(financingIrr(1200, Array(12).fill(100)), 0);
  for (const [principal, receipts, delay] of [[0, [1], 0], [1, [], 0], [1, [NaN], 0], [1, [1], -1]]) assert.throws(() => financingIrr(principal, receipts, delay));
});
