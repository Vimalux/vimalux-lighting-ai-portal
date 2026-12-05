import React, { useState } from "react";
import { generateInvestorPdf } from "./investorReport.js";
import { investorT } from "./investorReportCopy.js";

export default function InvestorReportPanel({ project, result }) {
  const [failed, setFailed] = useState(false);
  const t = investorT(project.language);
  return <section className="card" data-investor-report>
    <h3>{t.title}</h3>
    <p>{result.dealType === "finance" ? t.intro : t.unsupported}</p>
    {result.dealType === "finance" && <button onClick={() => {
      setFailed(false);
      try { generateInvestorPdf(project, result); } catch { setFailed(true); }
    }}>{t.download}</button>}
    {failed && <p role="alert">{t.error}</p>}
  </section>;
}
