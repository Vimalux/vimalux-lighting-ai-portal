import React from "react";
import { energyBreakdown, energyLabels, energyColors, energyChartPresentation, energySegmentTextColor } from "./customerEnergyBreakdown.js";

export function CustomerEnergyBreakdown({ project, result, num, money }) {
  const m = energyBreakdown(result), l = energyLabels(project.language);
  const { bars, scale, legend, kpis, label: segmentLabel, legendTitle } = energyChartPresentation(m, project.language);
  const color = key => "rgb(" + energyColors[key].join(",") + ")";
  const price = Number(project.assumptions?.energyPrice);
  const hasPrice = project.assumptions?.energyPrice !== null && project.assumptions?.energyPrice !== undefined && project.assumptions?.energyPrice !== "" && Number.isFinite(price) && price >= 0;
  return <section className="customer-energy-breakdown card" aria-label={l.title}>
    <h3>{l.title}</h3><p className="hint">{l.subtitle}</p>
    {!m.available ? <p>{l.unavailable}</p> : <>
      <div className="kpis">
        {kpis.map(({label, value, percentage}) =>
          <div className="kpi" key={label}><span>{label}</span><strong>{value == null ? "-" : percentage ? num(value,1) + "%" : num(value) + " " + l.unit}</strong></div>)}
      </div>
      <div style={{display:"grid", gap:12, margin:"16px 0"}}>
        {bars.map(bar => <div key={bar.label}>
          <div style={{display:"flex",justifyContent:"space-between",gap:12,marginBottom:4}}><span>{bar.label}</span><strong>{num(bar.value)} {l.unit}</strong></div>
          <div style={{display:"flex",height:32,background:"#f1f5f9",borderRadius:4,overflow:"hidden"}}>
            {bar.segments.filter(segment => segment.value > 0).map(segment => {
              const width = segment.value / scale * 100;
              const caption = segmentLabel(segment.key);
              const pct = m.percent(segment.value);
              const title = caption + ": " + num(segment.value) + " " + l.unit;
              return <div key={segment.key} title={title} aria-label={title}
                style={{width: width + "%",background:color(segment.key),color:"rgb("+energySegmentTextColor(segment.key).join(",")+")",flexShrink:0,display:"flex",alignItems:"center",justifyContent:"center",overflow:"hidden",whiteSpace:"nowrap",fontWeight:600,fontSize:11,containerType:"inline-size"}}>
                {width >= 7 && <span style={{maxWidth:"100%",overflow:"hidden",textOverflow:"ellipsis",padding:"0 3px"}}>{caption}{width >= 21 && segment.key !== "existing" && segment.key !== "baseline" && pct != null ? " "+num(pct,1)+"%" : ""}</span>}
              </div>;
            })}
          </div>
        </div>)}
        {legend.length > 0 && <div className="energy-chart-legend" aria-label={legendTitle} style={{padding:"10px 12px",background:"#f8fafc",borderRadius:6}}>
          <strong style={{fontSize:12}}>{legendTitle}</strong>
          <div style={{display:"flex",flexWrap:"wrap",gap:"8px 18px",marginTop:8}}>
            {legend.map(item => <div key={item.key} data-energy-legend={item.key} style={{display:"flex",alignItems:"center",gap:6,fontSize:12}}>
              <span aria-hidden="true" style={{width:12,height:12,borderRadius:2,background:color(item.key),flexShrink:0}} />
              <span>{item.label}: <strong>{num(item.value)} {l.unit}{item.percent == null ? "" : " · "+num(item.percent,1)+"%"}</strong></span>
            </div>)}
          </div>
        </div>}
      </div>
      <div className="table-scroll"><table>
        <thead><tr>{[l.component,l.unit,l.share,l.value].map(label => <th key={label}>{label}</th>)}</tr></thead>
        <tbody>{m.rows.map(row => <tr key={row.key}>
          <td>{(row.saving && !row.total || ["existing","residual","gridResidual","baseline"].includes(row.key)) && <span aria-hidden="true" style={{display:"inline-block",width:10,height:10,marginRight:6,background:color(row.key === "gridResidual" ? "residual" : row.key)}} />}{l[row.key]}</td>
          <td>{num(row.value)}</td>
          <td>{(row.saving || row.share) && m.baseline > 0 ? num(m.percent(row.value),1) + "%" : "-"}</td>
          <td>{row.saving && hasPrice ? money(row.value * price) : "-"}</td>
        </tr>)}</tbody>
      </table></div>
      <p className="hint">{m.retainedFixedDimmingSavingKwh > 0 ? l.retainedNote : l.note}</p>
      {m.hybrid > 0 && <p className="hint">{l.hybridNote}</p>}
      {!m.reconciled && <p className="hint">{l.mismatch}</p>}
      {m.negative && <p className="hint">{l.increase}</p>}
      {m.baseline <= 0 && <p className="hint">{l.noBaseline}</p>}
      <p className="hint">{l.rounding}</p>
    </>}
  </section>;
}
