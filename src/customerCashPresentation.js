import { customerVatTypeLabel } from "./customerVatProfile.js";
import { formatNumber } from "./i18n.js";

const number = (v, fallback = 0) => v !== null && v !== undefined && Number.isFinite(Number(v)) ? Number(v) : fallback;

// Read-only view of the existing authoritative VAT-adjusted cash flow.
// Never overwrite commercial prices, VAT settings, or internal profitability.
export function customerCashMetrics(result = {}) {
  const rows = result.customerCashFlowRows ?? result.cashFlowRows ?? [];
  const first = rows[0];
  const cash = result.dealType === "cash";
  const allInclusive = result.dealType === "noleggio_operativo";
  const cumulative = row => number(row.customerCumulative ?? row.cumulative);
  const net = row => number(row.customerNetCashFlow ?? row.netCashFlow);
  const initialInvestment = first ? Math.max(0, net(first) - cumulative(first)) : cash ? number(result.vatSummary?.municipalityCapexCash ?? result.totalCapex) : 0;
  const annualNet = first ? net(first) : number(result.customerCashAnnualNetBenefit ?? result.customerAnnualNetBenefit);
  const annualPayment = first ? number(first.customerGrossPayment ?? first.payment) + number(first.customerGrossServiceOpex ?? first.serviceOpex ?? (allInclusive ? 0 : first.opex)) : number(result.customerGrossAnnualPayment ?? result.customerAnnualPayment);
  const annualService = allInclusive ? number(result.vatSummary?.annualOpexNet ?? result.totalAnnualOpex)
    : first ? number(first.customerGrossServiceOpex ?? first.serviceOpex ?? first.opex) : number(result.vatSummary?.municipalityAnnualOpexCash ?? result.totalAnnualOpex);
  const annualFinancing = first ? number(first.customerGrossPayment ?? first.payment) : number(result.financingAnnualPayment);
  return {
    cash, allInclusive, initialInvestment, annualPayment, annualService, annualFinancing, annualNet,
    payback: cash ? (annualNet > 0 ? initialInvestment / annualNet : null) : result.payback,
    roiPercent: cash ? (initialInvestment > 0 ? annualNet / initialInvestment * 100 : 0) : result.roiPercent,
    breakEvenYear: rows.find(row => cumulative(row) >= 0)?.year ?? null,
    positiveFirstYear: first ? cumulative(first) >= 0 : false,
    npv: result.customerCashNpv ?? result.npv,
    lifecycle: result.customerCashLifecycleResult ?? result.lifecycleResult,
    recoverablePercent: number(result.vatSummary?.recoverablePercent),
  };
}
const labels = {
  it: { vatImpact: "impatto IVA", effective: "IVA non recuperabile inclusa", net: "netto IVA", recoverable: "IVA recuperabile", initial: "Investimento iniziale cliente", annualService: "OPEX annuo cliente", monthlyService: "OPEX mensile cliente", includedService: "OPEX servizi incluso nel canone - netto IVA", annualLaaS: "Canone annuale LaaS / Noleggio tutto incluso", monthlyLaaS: "Canone mensile LaaS / Noleggio tutto incluso", annualPayment: "Pagamento annuo cliente", monthlyPayment: "Pagamento mensile cliente", contractCash: "Pagamenti contrattuali cliente", capexVat: "IVA CAPEX non recuperabile", effectiveCapex: "Investimento iniziale cliente", technical: "netto IVA", breakEven: "Break-even cash cumulato", year: "Anno", years: "anni", payback: "Payback cliente", roi: "ROI cliente", basis: "Cash flow e KPI cliente", disclaimer: "Aliquote e detraibilità da verificare per il contratto." },
  en: { vatImpact: "VAT impact", effective: "incl. non-recoverable VAT", net: "excl. VAT", recoverable: "Recoverable VAT", initial: "Customer initial investment", annualService: "Customer annual OPEX", monthlyService: "Customer monthly OPEX", includedService: "Service OPEX included in payment - excl. VAT", annualLaaS: "Annual all-inclusive LaaS / lease payment", monthlyLaaS: "Monthly all-inclusive LaaS / lease payment", annualPayment: "Customer annual payment", monthlyPayment: "Customer monthly payment", contractCash: "Customer contractual payments", capexVat: "Non-recoverable CAPEX VAT", effectiveCapex: "Customer initial investment", technical: "excl. VAT", breakEven: "Cumulative cash break-even", year: "Year", years: "years", payback: "Customer payback", roi: "Customer ROI", basis: "Customer cash flow and KPIs", disclaimer: "Validate rates and recoverability for the contract." },
  es: { vatImpact: "impacto del IVA", effective: "IVA no recuperable incluido", net: "sin IVA", recoverable: "IVA recuperable", initial: "Inversión inicial del cliente", annualService: "OPEX anual del cliente", monthlyService: "OPEX mensual del cliente", includedService: "OPEX de servicios incluido en la cuota - sin IVA", annualLaaS: "Cuota anual LaaS / arrendamiento todo incluido", monthlyLaaS: "Cuota mensual LaaS / arrendamiento todo incluido", annualPayment: "Pago anual del cliente", monthlyPayment: "Pago mensual del cliente", contractCash: "Pagos contractuales del cliente", capexVat: "IVA de CAPEX no recuperable", effectiveCapex: "Inversión inicial del cliente", technical: "sin IVA", breakEven: "Punto de equilibrio acumulado", year: "Año", years: "años", payback: "Recuperación de la inversión", roi: "ROI del cliente", basis: "Flujo de caja e indicadores del cliente", disclaimer: "Validar las tasas y la recuperabilidad para el contrato." },
  da: { vatImpact: "momseffekt", effective: "inkl. ikke-fradragsberettiget moms", net: "ekskl. moms", recoverable: "Momsfradrag", initial: "Kundens initialinvestering", annualService: "Kundens årlige OPEX", monthlyService: "Kundens månedlige OPEX", includedService: "Service-OPEX inkluderet i ydelsen - ekskl. moms", annualLaaS: "Årlig LaaS / leasingydelse alt inklusive", monthlyLaaS: "Månedlig LaaS / leasingydelse alt inklusive", annualPayment: "Kundens årlige betaling", monthlyPayment: "Kundens månedlige betaling", contractCash: "Kundens kontraktbetalinger", capexVat: "Ikke-fradragsberettiget CAPEX-moms", effectiveCapex: "Kundens initialinvestering", technical: "ekskl. moms", breakEven: "Kumulativt break-even", year: "År", years: "år", payback: "Kundens tilbagebetalingstid", roi: "Kundens ROI", basis: "Kundens cash flow og nøgletal", disclaimer: "Satser og fradragsret skal verificeres for kontrakten." },
};
export const customerCashLabels = lang => labels[lang] || labels.en;
export function customerCashBasis(project, result) {
  const lang = project.language || "en", l = customerCashLabels(lang);
  const m = customerCashMetrics(result);
  return customerVatTypeLabel(project, lang) + " | " + l.recoverable + ": " + formatNumber(m.recoverablePercent, lang, 1) + "% | " + l.basis + ": " + (m.recoverablePercent === 100 ? l.net : l.effective) + ".";
}
