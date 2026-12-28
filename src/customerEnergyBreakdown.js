// Presentation only: all energy stages come from the authoritative Business Case.
const finite = (value) => value !== null && value !== undefined && value !== "" && Number.isFinite(Number(value));
const n = (value) => finite(value) ? Number(value) : 0;
const close = (a, b) => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));
export const energyColors = {
  nominal: [148, 163, 184], existing: [203, 213, 225], baseline: [37, 99, 155],
  residual: [100, 116, 139], led: [132, 204, 22], fixed: [14, 165, 233], clo: [20, 184, 166],
  adaptive: [21, 128, 61], hybrid: [234, 179, 8],
};
const copy = {
  it: {
    title: "Analisi dei consumi energetici", subtitle: "Anno 1 - confronto dell'intero impianto a parità di perimetro.",
    nominal: "Consumo nominale esistente", existing: "Dimmerazione esistente (già acquisita)", baseline: "Consumo attuale di riferimento",
    led: "Risparmio LED incrementale", ledStage: "Consumo dopo upgrade LED", fixed: "Profilo fisso mantenuto sui nuovi LED (informativo, già incluso)", fixedStage: "Consumo dopo LED + profilo fisso", clo: "Risparmio CLO", cloStage: "Consumo dopo CLO",
    adaptive: "Risparmio Adaptive Dimming", hybrid: "Hybrid Solar - offset dalla rete", residual: "Consumo finale", gridResidual: "Prelievo finale dalla rete",
    total: "Risparmio annuo totale", gridTotal: "Riduzione annua del prelievo", composition: "Composizione del consumo di riferimento", unit: "kWh/anno",
    share: "% baseline", component: "Componente", value: "Valore energia/anno", currentShort: "Attuale", finalShort: "Dopo intervento", savedShort: "Risparmio",
    note: "La dimmerazione esistente è già inclusa nel consumo di riferimento. Se non viene mantenuta sui nuovi LED, il confronto considera il profilo dopo intervento senza tale dimmerazione. Da verificare in sito.",
    retainedNote: "Il profilo fisso esistente è mantenuto sui nuovi LED, se tecnicamente riproducibile, ed è già incluso nel consumo post-LED: la riga informativa del profilo NON è un risparmio da sommare una seconda volta. CLO segue il profilo fisso; PowerAiD rappresenta solo il risparmio incrementale successivo. La dimmerazione fissa, da sola, non garantisce il rispetto delle norme illuminotecniche; verificare progetto e controllo adattivo in sito.",
    rounding: "Valori arrotondati solo per la presentazione; possibili differenze di arrotondamento.",
    increase: "Una componente negativa indica un aumento di consumo. Le componenti positive non formano una barra al 100% della baseline in questo caso.",
    mismatch: "Dettaglio non riconciliato ai totali del Business Case; verificare i dati prima di attribuire i risparmi.",
    noBaseline: "Percentuali non applicabili: consumo di riferimento nullo.", unavailable: "Dati energetici non disponibili.",
    service: "Dettaglio canoni annui (netto IVA; già inclusi nei pagamenti)", fixedFee: "OPEX fisso servizi", adaptiveFee: "Acconto PowerAiD stimato (variabile, con conguaglio annuo)", fixedAdaptiveFee: "Corrispettivo Adaptive Dimming secondo contratto", serviceTotal: "Totale OPEX servizi",
    unchanged: "Consumo apparecchi non aggiornati", hybridNote: "Hybrid Solar riduce il prelievo dalla rete, non il fabbisogno elettrico degli apparecchi.",
  },
  en: {
    title: "Energy consumption analysis", subtitle: "Year 1 - comparison of the entire installation on a like-for-like scope.",
    nominal: "Existing nominal consumption", existing: "Existing dimming (already achieved)", baseline: "Current reference consumption",
    led: "LED saving at configured wattage", ledStage: "Consumption after LED upgrade", fixed: "Fixed profile retained on new LEDs (informational, already included)", fixedStage: "Consumption after LED + fixed profile", clo: "CLO saving", cloStage: "Consumption after CLO",
    adaptive: "Adaptive Dimming saving", hybrid: "Hybrid Solar - grid offset", residual: "Final consumption", gridResidual: "Final grid consumption",
    total: "Total annual energy saving", gridTotal: "Total annual grid reduction", composition: "Reference consumption breakdown", unit: "kWh/year",
    share: "% of baseline", component: "Component", value: "Annual energy value", currentShort: "Current", finalShort: "After upgrade", savedShort: "Saving",
    note: "Existing dimming is already included in the reference consumption. When not retained on the new LEDs, the proposed profile excludes it. Confirm on site.",
    retainedNote: "The existing fixed profile is included in the post-LED consumption where supported by compatible drivers. Its informational row is NOT an extra saving to be added again. CLO follows fixed dimming; PowerAiD is incremental to both. Fixed dimming alone does not ensure compliance with lighting standards; verify the design and adaptive control on site.",
    rounding: "Values are rounded for display only; rounding differences are possible.",
    increase: "A negative component indicates increased consumption. Positive components do not form a 100% baseline bar in this case.",
    mismatch: "Breakdown does not reconcile to Business Case totals; verify inputs before attributing savings.",
    noBaseline: "Percentages not applicable: zero reference consumption.", unavailable: "Energy data unavailable.",
    service: "Annual service fees (excl. VAT; already included in payments)", fixedFee: "Fixed service OPEX", adaptiveFee: "Estimated PowerAiD advance (variable, annual true-up)", fixedAdaptiveFee: "Adaptive Dimming fee per contract", serviceTotal: "Total service OPEX",
    unchanged: "Non-upgraded luminaire consumption", hybridNote: "Hybrid Solar reduces grid draw, not the electrical demand of the luminaires.",
  },
  es: {
    title: "Análisis del consumo energético", subtitle: "Año 1 - comparación de toda la instalación con el mismo alcance.",
    nominal: "Consumo nominal existente", existing: "Regulación existente (ya obtenida)", baseline: "Consumo actual de referencia",
    led: "Ahorro LED a potencia configurada", ledStage: "Consumo tras mejora LED", fixed: "Perfil fijo mantenido en LED nuevos (informativo, ya incluido)", fixedStage: "Consumo tras LED + perfil fijo", clo: "Ahorro CLO", cloStage: "Consumo tras CLO",
    adaptive: "Ahorro Adaptive Dimming", hybrid: "Hybrid Solar - reducción de red", residual: "Consumo final", gridResidual: "Consumo final de la red",
    total: "Ahorro energético anual total", gridTotal: "Reducción anual de la red", composition: "Desglose del consumo de referencia", unit: "kWh/año",
    share: "% de referencia", component: "Componente", value: "Valor energético anual", currentShort: "Actual", finalShort: "Tras la mejora", savedShort: "Ahorro",
    note: "La regulación existente ya se incluye en el consumo de referencia; confirmar si se mantiene en los nuevos LED.",
    retainedNote: "El perfil fijo existente ya está incluido en el consumo LED nuevo; su fila informativa NO constituye ahorro adicional. CLO sigue al perfil fijo y PowerAiD es incremental. La regulación fija por sí sola no garantiza el cumplimiento normativo; verificar el proyecto.",
    rounding: "Valores redondeados solo para presentación; puede haber diferencias de redondeo.",
    increase: "Un componente negativo indica un aumento de consumo. En este caso los componentes positivos no forman una barra del 100% de referencia.",
    mismatch: "El detalle no coincide con los totales del Business Case; verificar los datos antes de atribuir ahorros.",
    noBaseline: "Porcentajes no aplicables: consumo de referencia nulo.", unavailable: "Datos energéticos no disponibles.",
    service: "Cuotas anuales de servicio (sin IVA; ya incluidas en pagos)", fixedFee: "OPEX fijo de servicios", adaptiveFee: "Anticipo estimado PowerAiD (variable, ajuste anual)", fixedAdaptiveFee: "Cuota Adaptive Dimming según contrato", serviceTotal: "OPEX total de servicios",
    unchanged: "Consumo de luminarias no renovadas", hybridNote: "Hybrid Solar reduce el consumo de la red, no la demanda eléctrica de las luminarias.",
  },
  da: {
    title: "Analyse af energiforbruget", subtitle: "År 1 - sammenligning af hele installationen med samme afgrænsning.",
    nominal: "Eksisterende nominelt forbrug", existing: "Eksisterende dæmpning (allerede opnået)", baseline: "Nuværende referenceforbrug",
    led: "LED-besparelse ved indstillet effekt", ledStage: "Forbrug efter LED-opgradering", fixed: "Videreført fast profil på nye LED (information, allerede medregnet)", fixedStage: "Forbrug efter LED + fast profil", clo: "CLO-besparelse", cloStage: "Forbrug efter CLO",
    adaptive: "Adaptive Dimming-besparelse", hybrid: "Hybrid Solar - reduktion af netforbrug", residual: "Fremtidigt forbrug", gridResidual: "Fremtidigt netforbrug",
    total: "Samlet årlig energibesparelse", gridTotal: "Samlet årlig netreduktion", composition: "Referenceforbrugets sammensætning", unit: "kWh/år",
    share: "% af reference", component: "Komponent", value: "Årlig energiværdi", currentShort: "Nuværende", finalShort: "Efter opgradering", savedShort: "Besparelse",
    note: "Eksisterende dæmpning er allerede medregnet i referenceforbruget. Kontrollér om profilen videreføres på de nye LED.",
    retainedNote: "Den faste profil er allerede medregnet i forbruget for kompatible nye LED; informationsrækken må IKKE lægges til igen som en ekstra besparelse. CLO beregnes derefter; PowerAiD er en yderligere besparelse. Fast dæmpning alene garanterer ikke overholdelse af belysningskrav; verificér projektet.",
    rounding: "Værdier afrundes kun ved visning; afrundingsdifferencer kan forekomme.",
    increase: "En negativ komponent betyder øget forbrug. De positive komponenter danner i dette tilfælde ikke en 100%-referencebjælke.",
    mismatch: "Opdelingen stemmer ikke med Business Case-totalerne; verificér data, før besparelser tilskrives.",
    noBaseline: "Procenter kan ikke beregnes: referenceforbrug er nul.", unavailable: "Energidata er ikke tilgængelige.",
    service: "Årlige servicebetalinger (ekskl. moms; allerede inkluderet i betalingerne)", fixedFee: "Fast service-OPEX", adaptiveFee: "Forventet PowerAiD-aconto (variabel, årlig afregning)", fixedAdaptiveFee: "Adaptive Dimming-betaling jf. kontrakt", serviceTotal: "Samlet service-OPEX",
    unchanged: "Forbrug fra ikke-opgraderede armaturer", hybridNote: "Hybrid Solar reducerer netforbruget, ikke armaturernes elektriske energibehov.",
  },
};
export const energyLabels = (lang) => copy[lang] || copy.en;
export function energyBreakdown(result = {}) {
  const available = ["nominalSystemKwh", "existingDimmingSavingKwh", "baselineKwh", "ledKwh", "cloSavingKwh", "afterCloKwh", "powerAidSavingKwh", "finalKwh"].every((key) => finite(result[key]));
  const nominal = n(result.nominalSystemKwh), existing = n(result.existingDimmingSavingKwh);
  const baseline = n(result.baselineKwh);
  const fixed = Math.max(0, n(result.retainedFixedDimmingSavingKwh));
  const hasRetainedProfile = fixed > 1e-8 && finite(result.installedLedKwh);
  // Distinguish the effect of improved LED wattage from continuation of an already-existing
  // dimming schedule. Neither the old dimming nor its renewal should be sold as a new control saving.
  const ledStage = n(result.ledKwh), cloStage = n(result.afterCloKwh);
  const final = n(result.finalKwh), total = baseline - final;
  // Compare LEDs under the same retained operating profile (when explicitly selected).
  // Retained fixed dimming is INFO ONLY and must not be added as another saving.
  const led = baseline - ledStage, clo = n(result.cloSavingKwh), adaptive = n(result.powerAidSavingKwh);
  const hybrid = n(result.hybridSolarSavingKwh);
  const components = [{ key: "led", value: led }, { key: "clo", value: clo }, { key: "adaptive", value: adaptive }, { key: "hybrid", value: hybrid }]
    .filter(({ value }) => Math.abs(value) > 1e-8);
  const reconciled = available && [nominal, existing, baseline, ledStage, cloStage, final, fixed, clo, adaptive, hybrid].every((v) => v >= 0)
    && close(nominal - existing, baseline)
    && close(ledStage - clo, cloStage)
    && close(components.reduce((sum, item) => sum + item.value, 0), total);
  const stack = [{ key: "residual", value: final }, ...components].filter(({ value }) => value > 0);
  const negative = components.some(({ value }) => value < 0);
  const rows = [
    { key: "nominal", value: nominal }, { key: "existing", value: existing === 0 ? 0 : -existing },
    { key: "baseline", value: baseline }, { key: "ledStage", value: ledStage },
    { key: "led", value: led, saving: true },
    ...(hasRetainedProfile ? [{ key: "fixed", value: fixed, saving: false }] : []),
    ...(result.cmsEnabled || clo !== 0 ? [{ key: "clo", value: clo, saving: true }, { key: "cloStage", value: cloStage }] : []),
    ...(result.powerAidEnabled || adaptive !== 0 ? [{ key: "adaptive", value: adaptive, saving: true }] : []),
    ...(hybrid !== 0 ? [{ key: "hybrid", value: hybrid, saving: true }] : []),
    { key: hybrid > 0 ? "gridResidual" : "residual", value: final, share: true },
    { key: hybrid > 0 ? "gridTotal" : "total", value: total, saving: true, total: true },
    ...(n(result.notUpgradedBaselineKwh) > 0 ? [{ key: "unchanged", value: n(result.notUpgradedBaselineKwh) }] : []),
  ];
  return { available, reconciled, negative, nominal, existing, baseline, final, total, hybrid, components, stack, rows,
    retainedFixedDimmingSavingKwh: hasRetainedProfile ? fixed : 0,
    percent: (value) => baseline > 0 ? value / baseline * 100 : null };
}
// Shared, localized chart annotations for screen and PDF. Table labels stay
// stable for existing report consumers. No energy values are recalculated.
const chartCopy = {
  it: { current: "Consumo attuale (dopo dimmerazione esistente)", composition: "Consumo finale e risparmi per tecnologia", final: "Consumo finale con soluzione VIMALUX", gridFinal: "Prelievo finale con soluzione VIMALUX", reduction: "Riduzione energetica", gridReduction: "Riduzione del prelievo", legend: "Legenda - quota del consumo attuale", residual: "Consumo residuo", gridResidual: "Prelievo residuo", existing: "Dimmerazione esistente", baseline: "Consumo attuale", nominal: "Consumo nominale", led: "LED", clo: "CLO", adaptive: "Adaptive Dimming", hybrid: "Hybrid Solar" },
  en: { current: "Current consumption (after existing dimming)", composition: "Final consumption and savings by technology", final: "Final consumption with VIMALUX", gridFinal: "Final grid consumption with VIMALUX", reduction: "Energy reduction", gridReduction: "Grid consumption reduction", legend: "Legend - share of current consumption", residual: "Remaining consumption", gridResidual: "Remaining grid consumption", existing: "Existing dimming", baseline: "Current consumption", nominal: "Nominal consumption", led: "LED", clo: "CLO", adaptive: "Adaptive Dimming", hybrid: "Hybrid Solar" },
  es: { current: "Consumo actual (tras la regulación existente)", composition: "Consumo final y ahorro por tecnología", final: "Consumo final con VIMALUX", gridFinal: "Consumo final de la red con VIMALUX", reduction: "Reducción energética", gridReduction: "Reducción del consumo de red", legend: "Leyenda - cuota del consumo actual", residual: "Consumo residual", gridResidual: "Consumo residual de red", existing: "Regulación existente", baseline: "Consumo actual", nominal: "Consumo nominal", led: "LED", clo: "CLO", adaptive: "Adaptive Dimming", hybrid: "Hybrid Solar" },
  da: { current: "Nuværende forbrug (efter eksisterende dæmpning)", composition: "Fremtidigt forbrug og besparelser pr. teknologi", final: "Fremtidigt forbrug med VIMALUX", gridFinal: "Fremtidigt netforbrug med VIMALUX", reduction: "Energireduktion", gridReduction: "Reduktion af netforbrug", legend: "Signatur - andel af nuværende forbrug", residual: "Resterende forbrug", gridResidual: "Resterende netforbrug", existing: "Eksisterende dæmpning", baseline: "Nuværende forbrug", nominal: "Nominelt forbrug", led: "LED", clo: "CLO", adaptive: "Adaptive Dimming", hybrid: "Hybrid Solar" },
};
export const energyChartLabels = lang => chartCopy[lang] || chartCopy.en;
export function energyChartPresentation(m, lang) {
  const l = energyLabels(lang), c = energyChartLabels(lang);
  const { bars, scale } = energyChartBars(m, { ...l, baseline: c.current, composition: c.composition, residual: c.final, gridResidual: c.gridFinal });
  const label = key => key === "residual" && m.hybrid > 0 ? c.gridResidual : c[key] || l[key];
  const legend = (m.reconciled && !m.negative ? m.stack : [{ key: "residual", value: m.final }])
    .filter(s => s.value > 0).map(s => ({ ...s, label: label(s.key), percent: m.percent(s.value) }));
  if (m.reconciled && m.existing > 0) legend.unshift({ key: "existing", label: l.existing, value: m.existing, percent: null });
  const kpis = [
    { label: c.baseline, value: m.baseline },
    { label: m.hybrid > 0 ? l.gridResidual : l.residual, value: m.final },
    { label: m.hybrid > 0 ? l.gridTotal : l.total, value: m.total },
    { label: m.hybrid > 0 ? c.gridReduction : c.reduction, value: m.percent(m.total), percentage: true },
  ];
  return { bars, scale, legend, kpis, label, legendTitle: c.legend };
}
export function energySegmentTextColor(key) {
  return ["existing", "led", "fixed", "clo", "hybrid", "nominal"].includes(key) ? [15, 23, 42] : [255, 255, 255];
}
export function energyChartBars(m, l) {
  const finalLabel = m.hybrid > 0 ? l.gridResidual : l.residual;
  const bars = [
    { label: l.nominal, value: m.nominal, segments: m.reconciled ? [{ key: "baseline", value: m.baseline }, { key: "existing", value: m.existing }] : [{ key: "nominal", value: m.nominal }] },
    { label: l.baseline, value: m.baseline, segments: [{ key: "baseline", value: m.baseline }] },
    ...(m.reconciled && !m.negative ? [{ label: l.composition, value: m.baseline, segments: m.stack }] : []),
    { label: finalLabel, value: m.final, segments: [{ key: "residual", value: m.final }] },
  ];
  return { bars, scale: Math.max(1, m.nominal, m.baseline, m.final, ...bars.map(bar => bar.segments.reduce((sum, segment) => sum + Math.max(0, segment.value), 0))) };
}
export function annualServiceFeeBreakdown(result = {}) {
  const fixed = n(result.fixedAnnualOpex), adaptive = n(result.powerAidCustomerFee), total = n(result.totalAnnualOpex);
  return finite(result.fixedAnnualOpex) && finite(result.powerAidCustomerFee) && finite(result.totalAnnualOpex)
    && fixed >= 0 && adaptive > 0 && close(fixed + adaptive, total)
    ? { fixed, adaptive, total } : null;
}
