import React from "react";
import { energyBreakdown, energyLabels, energyColors } from "./customerEnergyBreakdown.js";

export function CustomerEnergyBreakdown({ project, result, num, money }) {
  const m = energyBreakdown(result), l = energyLabels(project.language);
  const stackTotal = m.stack.reduce((sum, item) => sum + item.value, 0);
  const scale = Math.max(1, m.nominal, m.baseline, m.final, stackTotal);
  const bars = [
    { label: l.nominal, value: m.nominal, segments: m.reconciled ? [{ key: "baseline", value: m.baseline }, { key: "existing", value: m.existing }] : [{ key: "nominal", value: m.nominal }] },
    { label: l.baseline, value: m.baseline, segments: [{ key: "baseline", value: m.baseline }] },
    { label: m.reconciled && !m.negative ? l.composition : (m.hybrid > 0 ? l.gridResidual : l.residual), value: m.reconciled && !m.negative ? m.baseline : m.final,
      segments: m.reconciled && !m.negative ? m.stack : [{ key: "residual", value: m.final }] },
  ];
  const color = key => "rgb(" + energyColors[key].join(",") + ")";
  const price = Number(project.assumptions?.energyPrice);
  return <section className="customer-energy-breakdown card" aria-label={l.title}>
    <h3>{l.title}</h3><p className="hint">{l.subtitle}</p>
    {!m.available ? <p>{l.unavailable}</p> : <>
      <div className="kpis">
        {[[l.baseline, m.baseline], [m.hybrid > 0 ? l.gridResidual : l.residual, m.final], [m.hybrid > 0 ? l.gridTotal : l.total, m.total]].map(([label, value]) =>
          <div className="kpi" key={label}><span>{label}</span><strong>{num(value)} {l.unit}</strong></div>)}
      </div>
      <div style={{display:"grid", gap:12, margin:"16px 0"}}>
        {bars.map(bar => <div key={bar.label}>
          <div style={{display:"flex",justifyContent:"space-between",gap:12,marginBottom:4}}><span>{bar.label}</span><strong>{num(bar.value)} {l.unit}</strong></div>
          <div style={{display:"flex",height:24,background:"#f1f5f9",borderRadius:4,overflow:"hidden"}}>
            {bar.segments.filter(segment => segment.value > 0).map(segment =>
              <div key={segment.key} title={l[segment.key] + ": " + num(segment.value) + " " + l.unit}
                style={{width: segment.value / scale * 100 + "%",background:color(segment.key),flexShrink:0}} />)}
          </div>
        </div>)}
      </div>
      <div className="table-scroll"><table>
        <thead><tr>{[l.component,l.unit,l.share,l.value].map(label => <th key={label}>{label}</th>)}</tr></thead>
        <tbody>{m.rows.map(row => <tr key={row.key}>
          <td>{(row.saving && !row.total || ["existing","residual","gridResidual","baseline"].includes(row.key)) && <span aria-hidden="true" style={{display:"inline-block",width:10,height:10,marginRight:6,background:color(row.key === "gridResidual" ? "residual" : row.key)}} />}{l[row.key]}</td>
          <td>{num(row.value)}</td>
          <td>{(row.saving || row.share) && m.baseline > 0 ? num(m.percent(row.value),1) + "%" : "-"}</td>
          <td>{row.saving && Number.isFinite(price) && price >= 0 ? money(row.value * price) : "-"}</td>
        </tr>)}</tbody>
      </table></div>
      <p className="hint">{l.note}</p>
      {m.hybrid > 0 && <p className="hint">{l.hybridNote}</p>}
      {!m.reconciled && <p className="hint">{l.mismatch}</p>}
      {m.negative && <p className="hint">{l.increase}</p>}
      {m.baseline <= 0 && <p className="hint">{l.noBaseline}</p>}
      <p className="hint">{l.rounding}</p>
    </>}
  </section>;
}
