import React, { useMemo } from "react";
import { compareHybridSolutions, hybridComparisonGroups, standardAlternatives } from "./hybridComparison.js";

const fmt = (v, language = "it", digits = 0) => {
  if (v == null || !Number.isFinite(Number(v))) return "—";
  return new Intl.NumberFormat(language === "da" ? "da-DK" : language === "en" ? "en-GB" : "it-IT", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(Number(v));
};
const euro = (v, lang) => Number.isFinite(Number(v)) ? `${fmt(v, lang, 0)} €` : "—";

export default function HybridComparisonPanel({ p, update, readOnly = false }) {
  const language = p.language || "it";
  const it = language === "it";
  const hybridGroups = useMemo(() => hybridComparisonGroups(p), [p]);
  const comparison = useMemo(() => compareHybridSolutions(p), [p]);
  if (!hybridGroups.length) return null;
  const config = p.hybridComparison || {};
  const alternativeIds = config.alternativeProductIds || {};
  const updateConfig = (patch) => update(["hybridComparison"], { ...config, ...patch });
  const selectedProduct = (groupId, productId) => updateConfig({
    alternativeProductIds: { ...alternativeIds, [groupId]: productId },
  });
  const setNumeric = (key, value) => updateConfig({ [key]: Number(value) || 0 });
  const itemCount = hybridGroups.reduce((sum, { group }) => sum + Number(group.quantity || 0), 0);
  return <section className="card" data-hybrid-comparison>
    <h2>{it ? "Confronto economico · Smart LED vs Hybrid Solar/Grid" : "Economic comparison · Smart LED vs Hybrid Solar/Grid"}</h2>
    <p className="hint">{it
      ? "Scenari sullo stesso impianto e con gli stessi parametri illuminotecnici, CLO e PowerAiD. Selezionare per ogni gruppo ibrido un'alternativa LED alimentata solo da rete. Nessuna modifica viene applicata ai prodotti del Business Case."
      : "Both scenarios use the same site, configured lighting wattage, CLO and PowerAiD. Choose a grid-only LED alternative for each hybrid group. The Business Case product selections are not changed."}</p>
    <p className="hint"><strong>{it ? "Batteria inclusa:" : "Battery included:"}</strong> {it
      ? "il prezzo dell'apparecchio ibrido comprende già la batteria. Nessun CAPEX batteria aggiuntivo viene conteggiato."
      : "the hybrid luminaire price already includes the battery. No separate upfront battery CAPEX is added."}</p>

    <div className="table-scroll"><table><thead><tr>
      <th>{it ? "Gruppo" : "Group"}</th>
      <th>{it ? "Qtà" : "Qty"}</th>
      <th>{it ? "Ibrido selezionato" : "Selected hybrid"}</th>
      <th>{it ? "Alternativa LED di rete" : "Grid LED alternative"}</th>
    </tr></thead><tbody>{hybridGroups.map(({ group, hybridProduct }) => {
      const alternatives = standardAlternatives(p, hybridProduct);
      return <tr key={group.id}>
        <td>{group.name || group.id}</td>
        <td>{fmt(group.quantity, language)}</td>
        <td>{hybridProduct.model || hybridProduct.name || hybridProduct.id} · {fmt(hybridProduct.salesPrice, language)} €</td>
        <td><select aria-label={`LED alternativa ${group.name || group.id}`} value={alternativeIds[group.id] || ""} disabled={readOnly} onChange={(e) => selectedProduct(group.id, e.target.value)}>
          <option value="">{it ? "Selezionare il prodotto di rete" : "Choose grid-only product"}</option>
          {alternatives.map((item) => <option value={item.id} key={item.id}>{item.model || item.name || item.id} · {fmt(item.wattage, language)} W · {fmt(item.salesPrice, language)} €</option>)}
        </select></td>
      </tr>;
    })}</tbody></table></div>

    <div className="form-grid" style={{ marginTop: 16 }}>
      <label><span>{it ? "Maggior manutenzione ibrido per armatura (€/anno)" : "Extra hybrid maintenance per luminaire (€/year)"}</span>
        <input type="number" step="0.5" min="0" value={config.extraAnnualMaintenancePerUnit || 0} disabled={readOnly} onChange={(e) => setNumeric("extraAnnualMaintenancePerUnit", e.target.value)} />
      </label>
      <label><span>{it ? "Eventuale anno sostituzione batteria (0 = non modellato)" : "Optional battery replacement year (0 = not modelled)"}</span>
        <select value={config.batteryReplacementYear || 0} disabled={readOnly} onChange={(e) => setNumeric("batteryReplacementYear", e.target.value)}>
          <option value="0">0 · {it ? "Non modellato" : "Not modelled"}</option>
          {Array.from({ length: 15 }, (_, i) => <option value={i + 1} key={i + 1}>{it ? "Anno" : "Year"} {i + 1}</option>)}
        </select>
      </label>
      <label><span>{it ? "Eventuale sostituzione batteria (€/armatura)" : "Optional future battery replacement (€/luminaire)"}</span>
        <input type="number" step="1" min="0" value={config.batteryReplacementCostPerUnit || 0} disabled={readOnly} onChange={(e) => setNumeric("batteryReplacementCostPerUnit", e.target.value)} />
      </label>
    </div>

    <p className="hint">{it
      ? "La sostituzione futura della batteria è distinta dalla batteria già inclusa nel prezzo iniziale. Finché durata e garanzia non sono note, usare VAN come stima preliminare."
      : "Future battery replacement is distinct from the battery included in the initial price. Until warranty and lifetime are known, NPV remains preliminary."}</p>

    {comparison.issues.length > 0 && <p className="hint" role="status" style={{ color: "#b42318" }}>{comparison.issues.join(" · ")}</p>}
    {comparison.warnings.map((message, index) => <p className="hint" key={index} style={{ color: "#855d09" }}>{message}</p>)}
    {comparison.ready && <>
      <div className="kpis" style={{ marginTop: 14 }}>
        <div className="kpi"><span>{it ? "Armature ibride valutate" : "Hybrid luminaires compared"}</span><strong>{fmt(itemCount, language)}</strong></div>
        <div className="kpi"><span>{it ? "Extra CAPEX Hybrid (batteria inclusa)" : "Extra Hybrid CAPEX (battery included)"}</span><strong>{euro(comparison.capexPremium, language)}</strong></div>
        <div className="kpi"><span>{it ? "Prelievo di rete evitato" : "Grid purchases avoided"}</span><strong>{fmt(comparison.annualGridSavingKwh, language)} kWh/{it ? "anno" : "year"}</strong></div>
        <div className="kpi"><span>{it ? "Risparmio aggiuntivo anno 1" : "Extra annual net saving"}</span><strong>{euro(comparison.netAdditionalAnnualSavingEUR, language)}</strong></div>
      </div>
      <div className="table-scroll" style={{ marginTop: 16 }}><table><thead><tr>
        <th>{it ? "Indicatore" : "Metric"}</th><th>A · Smart LED ({it ? "rete" : "grid"})</th><th>B · Hybrid Smart Solar/Grid</th><th>{it ? "Differenza (B - A)" : "Difference (B - A)"}</th>
      </tr></thead><tbody>
        <tr><td>CAPEX {it ? "impianto" : "project"}</td><td>{euro(comparison.standard.totalCapex, language)}</td><td>{euro(comparison.hybrid.totalCapex, language)}</td><td>{euro(comparison.capexPremium, language)}</td></tr>
        <tr><td>{it ? "Prelievo da rete (kWh/anno)" : "Grid consumption (kWh/year)"}</td><td>{fmt(comparison.standard.finalKwh, language)}</td><td>{fmt(comparison.hybrid.finalKwh, language)}</td><td>−{fmt(comparison.annualGridSavingKwh, language)}</td></tr>
        <tr><td>{it ? "Costo energia rete (€/anno)" : "Annual grid electricity cost"}</td><td>{euro(comparison.standard.finalKwh * Number(p.assumptions.energyPrice || 0), language)}</td><td>{euro(comparison.hybrid.finalKwh * Number(p.assumptions.energyPrice || 0), language)}</td><td>−{euro(comparison.annualGridSavingEUR, language)}</td></tr>
        <tr><td>{it ? "Payback complessivo (anni)" : "Overall payback (years)"}</td><td>{fmt(comparison.standard.payback, language, 1)}</td><td>{fmt(comparison.hybrid.payback, language, 1)}</td><td>—</td></tr>
      </tbody></table></div>

      <h3 style={{ marginTop: 18 }}>{it ? "Convenienza del solo sovrapprezzo Hybrid" : "Value of the Hybrid price premium only"}</h3>
      <p className="hint">{it ? "VAN incrementale non finanziario: il confronto iniziale sottrae solo la differenza di prezzo fra apparecchi; le batterie sono già nel prezzo Hybrid." : "Incremental unfinanced NPV: only the initial luminaire price difference is counted; batteries are included in the Hybrid price."}</p>
      <div className="kpis">
        <div className="kpi"><span>{it ? "Rientro semplice del sovrapprezzo" : "Simple payback of price premium"}</span><strong>{comparison.simpleExtraPayback == null ? "—" : `${fmt(comparison.simpleExtraPayback, language, 1)} ${it ? "anni" : "years"}`}</strong></div>
        {comparison.projections.map((projection) => <div className="kpi" key={projection.years}><span>VAN / NPV {projection.years} {it ? "anni" : "years"}</span><strong>{euro(projection.npv, language)}</strong></div>)}
      </div>
      <p className="hint">{it
        ? "Calcolo preliminare: non include finanza, imposte, degrado fotovoltaico, revisione di garanzia e sostituzione batteria se non inserita sopra. Le prestazioni invernali e la fotometria dei prodotti alternativi richiedono convalida."
        : "Preliminary calculation: excludes financing, taxes, PV degradation, warranty adjustments and battery replacement unless explicitly entered above. Winter performance and photometric equivalence require verification."}</p>
    </>}
  </section>;
}
