import React, { useMemo } from "react";
import { compareHybridSolutions, hybridComparisonSelectionRows, standardAlternatives, hybridAlternatives } from "./hybridComparison.js";
import { generateHybridComparisonPdf } from "./hybridComparisonPdf.js";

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
  const comparisonRows = useMemo(() => hybridComparisonSelectionRows(p), [p]);
  const comparison = useMemo(() => compareHybridSolutions(p), [p]);
  if (!comparisonRows.length || !p.catalogue?.led?.some((item) => item?.hybrid)) return null;
  const config = p.hybridComparison || {};
  const alternativeIds = config.alternativeProductIds || {};
  const hybridIds = config.hybridProductIds || {};
  const updateConfig = (patch) => update(["hybridComparison"], { ...config, ...patch });
  const removeRowOverride = (table, groupId) => {
    const next = { ...(config[table] || {}) };
    delete next[groupId];
    return next;
  };
  const selectedStandard = (groupId, productId) => updateConfig({
    alternativeProductIds: { ...alternativeIds, [groupId]: productId },
    standardPrices: removeRowOverride("standardPrices", groupId),
    standardWattages: removeRowOverride("standardWattages", groupId),
  });
  const selectedHybrid = (groupId, productId) => updateConfig({
    hybridProductIds: { ...hybridIds, [groupId]: productId },
    hybridPrices: removeRowOverride("hybridPrices", groupId),
    hybridWattages: removeRowOverride("hybridWattages", groupId),
  });
  const setPrice = (kind, groupId, value) => {
    const key = kind === "standard" ? "standardPrices" : "hybridPrices";
    updateConfig({ [key]: { ...(config[key] || {}), [groupId]: Number(value) || 0 } });
  };
  const setWattage = (kind, groupId, value) => {
    const key = kind === "standard" ? "standardWattages" : "hybridWattages";
    updateConfig({ [key]: { ...(config[key] || {}), [groupId]: Number(value) || 0 } });
  };
  const setNumeric = (key, value) => updateConfig({ [key]: Number(value) || 0 });
  const itemCount = comparison.hybridCount;
  return <section className="card" data-hybrid-comparison>
    <h2>{it ? "Confronto economico · Smart LED vs Hybrid Solar/Grid" : "Economic comparison · Smart LED vs Hybrid Solar/Grid"}</h2>
    <p className="hint">{it
      ? "Ogni gruppo in sostituzione viene mostrato con due prodotti: A = Smart LED da rete; B = Hybrid Smart oppure lo stesso LED di rete. Scegliere per ogni gruppo la coppia da confrontare; i gruppi non ibridi possono restare identici. Non cambia il Business Case originale."
      : "Each replacement group has two products: A = grid Smart LED, B = Hybrid Smart or unchanged grid LED. Choose the pair for each group. The original Business Case remains unchanged."}</p>
    <p className="hint"><strong>{it ? "Batteria inclusa:" : "Battery included:"}</strong> {it
      ? "il prezzo dell'apparecchio ibrido comprende già la batteria. Nessun CAPEX batteria aggiuntivo viene conteggiato."
      : "the hybrid luminaire price already includes the battery. No separate upfront battery CAPEX is added."}</p>

    <div className="table-scroll"><table><thead><tr>
      <th>{it ? "Gruppo da sostituire" : "Replacement group"}</th>
      <th>{it ? "Qtà" : "Qty"}</th>
      <th>{it ? "A · Smart LED rete" : "A · Grid Smart LED"}</th>
      <th>{it ? "B · Hybrid Smart / stessa rete" : "B · Hybrid Smart / same grid"}</th>
      <th>{it ? "A · W" : "A · W"}</th>
      <th>{it ? "B · W" : "B · W"}</th>
      <th>{it ? "A · Prezzo €/pz" : "A · Price €/unit"}</th>
      <th>{it ? "B · Prezzo €/pz" : "B · Price €/unit"}</th>
      <th>{it ? "Extra prezzo / pz" : "Extra unit price"}</th>
    </tr></thead><tbody>{comparisonRows.map((row) => {
      const standardOptions = standardAlternatives(p, row.selectedProduct);
      const hybridOptions = hybridAlternatives(p, row.selectedProduct);
      return <tr key={row.groupId}>
        <td>{row.name}</td>
        <td>{fmt(row.quantity, language)}</td>
        <td><select aria-label={`A Smart LED ${row.name}`} value={row.standardProductId} disabled={readOnly} onChange={(e) => selectedStandard(row.groupId, e.target.value)}>
          <option value="">{it ? "Selezionare LED di rete" : "Select grid-only LED"}</option>
          {standardOptions.map((product) => <option value={product.id} key={product.id}>{product.model || product.name || product.id} · {fmt(product.wattage, language)} W · {fmt(product.salesPrice, language)} €</option>)}
        </select></td>
        <td><select aria-label={`B Hybrid ${row.name}`} value={hybridIds[row.groupId] || (row.baseHybrid ? row.selectedProduct.id : "__same__")} disabled={readOnly} onChange={(e) => selectedHybrid(row.groupId, e.target.value)}>
          <option value="__same__">{it ? "Stesso LED di A (senza Hybrid)" : "Same LED as A (no Hybrid)"}</option>
          {hybridOptions.map((product) => <option value={product.id} key={product.id}>{product.model || product.name || product.id} · {fmt(product.wattage, language)} W · {fmt(product.salesPrice, language)} €</option>)}
        </select></td>
        <td><input aria-label={`A W ${row.name}`} type="number" step="1" min="1" style={{ width: 75 }} value={config.standardWattages?.[row.groupId] || row.standardWattage || ""} disabled={readOnly || !row.standardProduct} onChange={(e) => setWattage("standard", row.groupId, e.target.value)} /></td>
        <td><input aria-label={`B W ${row.name}`} type="number" step="1" min="1" style={{ width: 75 }} value={config.hybridWattages?.[row.groupId] || row.hybridWattage || ""} disabled={readOnly || !row.hybridProduct} onChange={(e) => setWattage("hybrid", row.groupId, e.target.value)} /></td>
        <td><input aria-label={`A price ${row.name}`} type="number" step="0.01" min="0" style={{ width: 90 }} value={row.standardProduct ? (config.standardPrices?.[row.groupId] ?? row.standardPrice) : ""} disabled={readOnly || !row.standardProduct} onChange={(e) => setPrice("standard", row.groupId, e.target.value)} /></td>
        <td><input aria-label={`B price ${row.name}`} type="number" step="0.01" min="0" style={{ width: 90 }} value={row.hybridProduct ? (row.hybridProductId === row.standardProductId ? row.standardPrice : config.hybridPrices?.[row.groupId] ?? row.hybridPrice) : ""} disabled={readOnly || !row.hybridProduct || row.hybridProductId === row.standardProductId} onChange={(e) => setPrice("hybrid", row.groupId, e.target.value)} /></td>
        <td>{row.standardProduct && row.hybridProduct ? euro(row.hybridPrice - row.standardPrice, language) : "—"}</td>
      </tr>;
    })}</tbody></table></div>

    <div className="form-grid" style={{ marginTop: 16 }}>
      <label><span>{it ? "Vita utile attesa della batteria (anni, 0 = da verificare)" : "Expected battery life (years, 0 = unverified)"}</span>
        <input aria-label="Expected battery life years" type="number" step="1" min="0" max="30" value={config.batteryExpectedLifeYears || 0} disabled={readOnly} onChange={(e) => setNumeric("batteryExpectedLifeYears", e.target.value)} />
      </label>
      <label><span>{it ? "Garanzia batteria (anni, 0 = da verificare)" : "Battery warranty (years, 0 = unverified)"}</span>
        <input aria-label="Battery warranty years" type="number" step="1" min="0" max="30" value={config.batteryWarrantyYears || 0} disabled={readOnly} onChange={(e) => setNumeric("batteryWarrantyYears", e.target.value)} />
      </label>
      <label><span>{it ? "Maggior manutenzione ibrido per armatura (€/anno)" : "Extra hybrid maintenance per luminaire (€/year)"}</span>
        <input type="number" step="0.5" min="0" value={config.extraAnnualMaintenancePerUnit || 0} disabled={readOnly} onChange={(e) => setNumeric("extraAnnualMaintenancePerUnit", e.target.value)} />
      </label>
      <label><span>{it ? "Eventuale anno sostituzione batteria (0 = non modellato)" : "Optional battery replacement year (0 = not modelled)"}</span>
        <select value={config.batteryReplacementYear || 0} disabled={readOnly} onChange={(e) => setNumeric("batteryReplacementYear", e.target.value)}>
          <option value="0">0 · {it ? "Non modellato" : "Not modelled"}</option>
          {Array.from({ length: 30 }, (_, i) => <option value={i + 1} key={i + 1}>{it ? "Anno" : "Year"} {i + 1}</option>)}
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
      <button type="button" className="primary" data-export-hybrid-pdf onClick={() => generateHybridComparisonPdf(p)}>{it ? "Scarica confronto A/B in PDF" : "Download A/B comparison PDF"}</button>
      <div className="kpis" style={{ marginTop: 14 }}>
        <div className="kpi"><span>{it ? "Armature ibride valutate" : "Hybrid luminaires compared"}</span><strong>{fmt(itemCount, language)}</strong></div>
        <div className="kpi"><span>{it ? "Extra CAPEX Hybrid (batteria inclusa)" : "Extra Hybrid CAPEX (battery included)"}</span><strong>{euro(comparison.capexPremium, language)}</strong></div>
        <div className="kpi"><span>{it ? "Differenza prelievo rete (A - B)" : "Grid difference (A - B)"}</span><strong>{fmt(comparison.annualGridSavingKwh, language)} kWh/{it ? "anno" : "year"}</strong></div>
        <div className="kpi"><span>{it ? "Risparmio aggiuntivo anno 1" : "Extra annual net saving"}</span><strong>{euro(comparison.netAdditionalAnnualSavingEUR, language)}</strong></div>
      </div>
      <div className="table-scroll" style={{ marginTop: 16 }}><table><thead><tr>
        <th>{it ? "Indicatore" : "Metric"}</th><th>A · Smart LED ({it ? "rete" : "grid"})</th><th>B · Hybrid Smart Solar/Grid</th><th>{it ? "Differenza (B - A)" : "Difference (B - A)"}</th>
      </tr></thead><tbody>
        <tr><td>CAPEX {it ? "impianto" : "project"}</td><td>{euro(comparison.standard.totalCapex, language)}</td><td>{euro(comparison.hybrid.totalCapex, language)}</td><td>{euro(comparison.capexPremium, language)}</td></tr>
        <tr><td>{it ? "Prelievo da rete (kWh/anno)" : "Grid consumption (kWh/year)"}</td><td>{fmt(comparison.standard.finalKwh, language)}</td><td>{fmt(comparison.hybrid.finalKwh, language)}</td><td>{fmt(-comparison.annualGridSavingKwh, language)}</td></tr>
        <tr><td>{it ? "Costo energia rete (€/anno)" : "Annual grid electricity cost"}</td><td>{euro(comparison.standard.finalKwh * Number(p.assumptions.energyPrice || 0), language)}</td><td>{euro(comparison.hybrid.finalKwh * Number(p.assumptions.energyPrice || 0), language)}</td><td>{euro(-comparison.annualGridSavingEUR, language)}</td></tr>
        <tr><td>{it ? "Payback complessivo (anni)" : "Overall payback (years)"}</td><td>{fmt(comparison.standard.payback, language, 1)}</td><td>{fmt(comparison.hybrid.payback, language, 1)}</td><td>—</td></tr>
      </tbody></table></div>

      <h3 style={{ marginTop: 18 }}>{it ? "Convenienza del solo sovrapprezzo Hybrid" : "Value of the Hybrid price premium only"}</h3>
      <p className="hint">{it ? "VAN incrementale non finanziario: il confronto iniziale sottrae solo la differenza di prezzo fra apparecchi; le batterie sono già nel prezzo Hybrid." : "Incremental unfinanced NPV: only the initial luminaire price difference is counted; batteries are included in the Hybrid price."}</p>
      <div className="kpis">
        <div className="kpi"><span>{it ? "Rientro semplice del sovrapprezzo" : "Simple payback of price premium"}</span><strong>{comparison.simpleExtraPayback == null ? "—" : `${fmt(comparison.simpleExtraPayback, language, 1)} ${it ? "anni" : "years"}`}</strong></div>
        <div className="kpi" data-project-term-npv><span>{it ? "VAN PERIODO PROGETTO" : "PROJECT-TERM NPV"} · {comparison.projectYears} {it ? "anni" : "years"}</span><strong>{euro(comparison.projectProjection.npv, language)}</strong></div>
        {comparison.projections.filter((projection) => projection.years !== comparison.projectYears).map((projection) => <div className="kpi" key={projection.years}><span>VAN / NPV {projection.years} {it ? "anni" : "years"} ({it ? "riferimento" : "reference"})</span><strong>{euro(projection.npv, language)}</strong></div>)}
      </div>
      <p className="hint">{it
        ? "Calcolo preliminare: non include finanza, imposte, degrado fotovoltaico, revisione di garanzia e sostituzione batteria se non inserita sopra. Le prestazioni invernali e la fotometria dei prodotti alternativi richiedono convalida."
        : "Preliminary calculation: excludes financing, taxes, PV degradation, warranty adjustments and battery replacement unless explicitly entered above. Winter performance and photometric equivalence require verification."}</p>
    </>}
  </section>;
}
