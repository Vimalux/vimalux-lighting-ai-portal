import React, { useMemo, useState } from "react";
import { generateInvestorPdf } from "./investorReport.js";
import { investorReportModel } from "./investorReportModel.js";
import { investorT } from "./investorReportCopy.js";
import InvestorPaymentCharts from "./InvestorPaymentCharts.jsx";

export default function InvestorReportPanel({ project, result }) {
  const [failed, setFailed] = useState(false);
  const t = investorT(project.language);
  const model = useMemo(() => { try { return investorReportModel(project, result); } catch { return null; } }, [project, result]);
  const locale = { da: "da-DK", it: "it-IT", en: "en-GB", es: "es-ES" }[project.language] || "en-GB";
  const number = value => new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(value);
  const money = value => new Intl.NumberFormat(locale, { style: "currency", currency: model.currency, maximumFractionDigits: 0 }).format(value);
  const kpis = model ? [[t.principal, money(model.principal)], [t.irr, `${number(model.grossIrr)}%`], [t.profit, money(model.grossInterest)], [t.roi, `${number(model.grossRoi)}%`], [t.moic, `${number(model.moic)}x`], [t.term, `${model.months} ${t.months}`]] : [];
  return <section className="card" data-investor-report>
    <h3>{t.title}</h3>
    <p>{project.project?.name} · {project.project?.businessCaseId}</p>
    <p>{result.dealType === "finance" ? t.intro : t.unsupported}</p>
    {model && <><div className="kpis investor-kpis">{kpis.map(([label, value]) => <div className="kpi" key={label}><span>{label}</span><strong>{value}</strong></div>)}</div><p className="hint">{t.roiHint}</p><p>{t.scope}</p><InvestorPaymentCharts model={model}/></>}
    {result.dealType === "finance" && <button onClick={() => {
      setFailed(false);
      try { generateInvestorPdf(project, result); } catch { setFailed(true); }
    }}>{t.download}</button>}
    {failed && <p role="alert">{t.error}</p>}
  </section>;
}
