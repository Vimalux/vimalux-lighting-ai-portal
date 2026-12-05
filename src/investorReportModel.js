// One initial investment followed by positive monthly receipts has a unique IRR.
export function financingIrr(principal, receipts, delayMonths = 0) {
  if (!Number.isFinite(principal) || principal <= 0 || !receipts.length || receipts.some(value => !Number.isFinite(value) || value <= 0) || !Number.isInteger(delayMonths) || delayMonths < 0) throw new Error("invalid_cashflows");
  const npv = rate => receipts.reduce((sum, value, index) => sum + value * Math.exp(-Math.log1p(rate) * (index + 1 + delayMonths)), -principal);
  let low = -.5, high = 1;
  while (npv(high) > 0 && high < 1e6) high *= 2;
  if (npv(low) < 0 || npv(high) > 0) throw new Error("irr_not_bracketed");
  for (let iteration = 0; iteration < 120; iteration++) {
    const mid = (low + high) / 2;
    if (npv(mid) > 0) low = mid; else high = mid;
  }
  return Math.expm1(12 * Math.log1p((low + high) / 2)) * 100;
}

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
  const monthlyReceipts = [];
  const monthly = [];
  for (let year = 1; year <= years; year++) {
    const opening = balance;
    let interest = 0, repayments = 0, receipts = 0;
    for (let month = 1; month <= 12; month++) {
      const charge = balance * monthlyRate;
      const repayment = year === years && month === 12 ? balance : payment - charge;
      interest += charge; repayments += repayment; receipts += charge + repayment;
      monthlyReceipts.push(charge + repayment);
      balance = Math.max(0, balance - repayment);
      monthly.push({ month: (year - 1) * 12 + month, receipt: charge + repayment, interest: charge, principal: repayment, closing: balance });
    }
    annual.push({ year, opening, receipts, interest, principal: repayments, closing: balance });
  }
  const totalReceipts = annual.reduce((sum, row) => sum + row.receipts, 0);
  const grossIrr = financingIrr(principal, monthlyReceipts);
  const scenario = (key, haircut, delay) => {
    const receipts = monthlyReceipts.map(value => value * (1 - haircut));
    const total = receipts.reduce((sum, value) => sum + value, 0);
    return { key, grossIrr: financingIrr(principal, receipts, delay), grossProfit: total - principal, moic: total / principal };
  };
  return {
    projectName: String(project.project?.name || ""), customer: String(project.customer?.name || ""),
    businessCase: String(project.project?.businessCaseId || ""), currency: String(project.project?.currency || "EUR"),
    country: String(project.customer?.country || ""), language: ["da", "it", "en", "es"].includes(project.language) ? project.language : "en",
    sourceUpdatedAt: String(project.updatedAt || ""), generatedAt, capex, upfront, principal,
    years, months: years * 12, nominalRate: rate, effectiveRate: ((1 + monthlyRate) ** 12 - 1) * 100,
    monthlyPayment: payment, totalReceipts, grossIrr, grossRoi: (totalReceipts / principal - 1) * 100, moic: totalReceipts / principal,
    monthlyService: Number.isFinite(result.totalAnnualOpex) ? result.totalAnnualOpex / 12 : null,
    scenarios: [scenario("base", 0, 0), scenario("delay", 0, 3), scenario("delay6", 0, 6), scenario("loss", .05, 0)],
    grossInterest: annual.reduce((s, row) => s + row.interest, 0), annual, monthly,
  };
}

export function investorPaymentTimeline(model, delayMonths = 0, horizon = model.months + delayMonths) {
  if (!Number.isInteger(delayMonths) || delayMonths < 0 || !Number.isInteger(horizon) || horizon < model.months + delayMonths) throw new Error("invalid_timeline");
  let cumulativeNet = -model.principal;
  const points = [{ month: 0, receipt: 0, cumulativeNet }];
  for (let month = 1; month <= horizon; month++) {
    const receipt = model.monthly[month - delayMonths - 1]?.receipt || 0;
    cumulativeNet += receipt;
    points.push({ month, receipt, cumulativeNet });
  }
  return { delayMonths, points, recoveryMonth: points.find(point => point.cumulativeNet >= -1e-7)?.month ?? null };
}
