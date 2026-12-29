const positive = value => Math.max(0, Number(value) || 0);

export function proposalSolutionScope(calculated = {}, legacy = {}, language = 'it') {
  const it = language === 'it';
  const upgrades = Math.round(positive(calculated.upgradedQuantity ?? legacy.upgradeLuminaires));
  const connected = Math.round(positive(calculated.smartQuantity ?? legacy.smartConnectedLuminaires));
  const nominal = positive(calculated.nominalSystemKwh);
  const existingSaving = positive(calculated.existingDimmingSavingKwh);
  const reduction = nominal ? existingSaving / nominal * 100 : 0;
  const retained = positive(calculated.retainedFixedDimmingSavingKwh);
  const keepProfile = calculated.retainExistingFixedDimming === true;
  const pilot = calculated?.proposalPilot || {};
  const pilotRows = [];
  if (pilot.noLcuInstallationFee) pilotRows.push([it ? "Configurazione LCU" : "LCU configuration",
    it ? "Nessun costo di configurazione/installazione LCU: 0 EUR/nodo. L'installazione degli apparecchi e una voce distinta nel CAPEX." : "No separate LCU configuration/installation fee: EUR 0/node. Luminaire installation is a separate CAPEX item."]);
  if (pilot.cmsVolumeBasis > 0) pilotRows.push([it ? "Canone CMS - ipotesi di volume" : "CMS fee - volume basis",
    it ? `Tariffa CMS pilota riferita a un potenziale di circa ${Math.round(pilot.cmsVolumeBasis).toLocaleString("it-IT")} punti luce. Non rappresenta un impegno di acquisto su tale volume.` : `Pilot CMS tariff based on approximately ${Math.round(pilot.cmsVolumeBasis).toLocaleString("en-GB")} potential lighting points; not a binding volume purchase commitment.`]);
  // This is a per-Business-Case exception. Never infer a free sensor merely
  // from PowerAiD activation, CMS volume, or Molinaro-like project names.
  if (pilot.trafficSensorFree === true) pilotRows.push([it ? "Sensore traffico - solo questo test" : "Traffic sensor - this pilot only", it
    ? "Fornitura del sensore di traffico gratuita solo per il presente progetto pilota (prezzo di acquisto 0 EUR). Posa, alimentazione, connettivita e manutenzione da definire separatamente. Nessuna estensione automatica ad altri Comuni."
    : "Traffic sensor hardware supplied free only for this specific pilot (EUR 0 purchase price). Installation, power, connectivity and maintenance to be agreed separately. Not a general offer for other municipalities."]);
  if (pilot.powerAidOptionalAddOn && calculated.powerAidEnabled) pilotRows.push([it ? "Attivazione Adaptive Dimming" : "Adaptive Dimming activation", it
    ? "Servizio aggiuntivo attivabile anche dopo LED/CMS. La presente simulazione include risparmi e acconti AD dall'anno 1; attivazione successiva richiede ricalcolo del cash flow."
    : "Optional add-on available after LED/CMS. This projection includes AD savings and advances from year 1; later activation requires an updated cash-flow scenario."]);
  const locale = { it: 'it-IT', en: 'en-GB', es: 'es-ES', da: 'da-DK' }[language] || 'en-GB';
  const percent = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(reduction);
  return {
    led: `${upgrades} ${it ? 'punti luce' : 'lighting points'}`,
    connected: `${connected} ${it ? 'punti luce Smart' : 'Smart lighting points'}`,
    adaptive: calculated.powerAidEnabled ? 'Adaptive Dimming' : (it
      ? 'Non incluso nella presente proposta. Eventuale servizio aggiuntivo da valutare separatamente.'
      : 'Not included in this proposal. Optional additional service to be assessed separately.'),
    pilotRows,
    adaptiveNoteRows: calculated.powerAidEnabled ? [[it ? 'PowerAiD - risparmio incrementale' : 'PowerAiD - incremental saving', it
      ? 'Stima aggiuntiva calcolata dopo LED, eventuale profilo fisso e CLO. Regolazione adattiva sul traffico reale, previa validazione illuminotecnica e dei dati.'
      : 'Additional saving estimated after LED, any fixed schedule and CLO. Traffic-adaptive control subject to photometric design and field-data validation.']] : [],
    existingDimmingRows: existingSaving > 0 ? [
      [it ? 'Dimmerazione fissa esistente' : 'Existing fixed dimming', it
        ? `Profilo configurato già incluso nel consumo di riferimento: riduzione media annua ${percent}%. Profilo da confermare sul sito. Non attribuito a VIMALUX.`
        : `Existing profile already included in baseline: average reduction ${percent}%. Not credited to VIMALUX.`],
      [it ? 'Profilo fisso dopo upgrade LED' : 'Fixed profile on upgraded LEDs', keepProfile
        ? (it ? `Mantenuto sui driver compatibili: ${Math.round(retained)} kWh/anno di consumo evitato sul nuovo LED. Da confermare con progetto e driver. La dimmerazione fissa non garantisce di per sé la conformità illuminotecnica.` : `Retained on compatible drivers: ${Math.round(retained)} kWh/year avoided on the new LEDs. Validate driver and lighting design. Fixed dimming alone does not ensure lighting compliance.`)
        : (it ? 'Non mantenuto nel calcolo: possibile effetto peggiorativo sul confronto. Verificare se il nuovo driver può riprodurre il profilo.' : 'Not retained in this calculation: comparison may disadvantage new LEDs. Verify whether the new driver can reproduce the profile.')],
    ] : [],
  };
}
