// Explicit export boundary: never include catalogue costs, commissions or internal margins.
export function investorReportModel(project, result, generatedAt = new Date().toISOString()) {
  if (result.dealType !== "finance") throw new Error("finance_only");
  const rate = Number(project.assumptions?.interestRate);
  const years = Number(result.financingYears);
  const capex = Number(result.totalCapex);
  const upfront = Math.max(0, Number(project.assumptions?.upfrontPayment) || 0);
  const principal = Math.max(0, capex - upfront);
  const payment = Number(result.financingMonthlyPayment);
  if (![rate, years, capex, payment].every(Number.isFinite) || rate < 0 || !Number.isInteger(years) || years < 1 || years > 100 || principal <= 0 || payment <= 0) throw new Error("invalid_financing");
  const monthlyRate = rate / 1200;
  const expected = monthlyRate ? principal * monthlyRate / (1 - (1 + monthlyRate) ** (-years * 12)) : principal / (years * 12);
  if (Math.abs(payment - expected) > 0.01) throw new Error("payment_mismatch");
  let balance = principal;
  const annual = [];
  for (let year = 1; year <= years; year++) {
    const opening = balance;
    let interest = 0, repayments = 0, receipts = 0;
    for (let month = 1; month <= 12; month++) {
      const charge = balance * monthlyRate;
      const repayment = year === years && month === 12 ? balance : payment - charge;
      interest += charge; repayments += repayment; receipts += charge + repayment;
      balance = Math.max(0, balance - repayment);
    }
    annual.push({ year, opening, receipts, interest, principal: repayments, closing: balance });
  }
  return {
    projectName: String(project.project?.name || ""), customer: String(project.customer?.name || ""),
    businessCase: String(project.project?.businessCaseId || ""), currency: String(project.project?.currency || "EUR"),
    country: String(project.customer?.country || ""), language: ["da", "it", "en", "es"].includes(project.language) ? project.language : "en",
    sourceUpdatedAt: String(project.updatedAt || ""), generatedAt, capex, upfront, principal,
    years, months: years * 12, nominalRate: rate, effectiveRate: ((1 + monthlyRate) ** 12 - 1) * 100,
    monthlyPayment: payment, totalReceipts: annual.reduce((s, row) => s + row.receipts, 0),
    grossInterest: annual.reduce((s, row) => s + row.interest, 0), annual,
  };
}
