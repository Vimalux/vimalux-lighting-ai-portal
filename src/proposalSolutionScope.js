const positive = value => Math.max(0, Number(value) || 0);
const fmt = (value, language, digits = 2) => new Intl.NumberFormat(
  { it: 'it-IT', en: 'en-GB', es: 'es-ES', da: 'da-DK' }[language] || 'en-GB',
  { minimumFractionDigits: digits, maximumFractionDigits: digits },
).format(Number(value) || 0);

export function proposalSolutionScope(calculated = {}, legacy = {}, language = 'it') {
  const it = language === 'it';
  const upgrades = Math.round(positive(calculated.upgradedQuantity ?? legacy.upgradeLuminaires));
  const connected = Math.round(positive(calculated.smartQuantity ?? legacy.smartConnectedLuminaires));
  const nominal = positive(calculated.nominalSystemKwh);
  const existingSaving = positive(calculated.existingDimmingSavingKwh);
  const existingPercent = nominal ? existingSaving / nominal * 100 : 0;
  const retained = positive(calculated.retainedFixedDimmingSavingKwh);
  const newNominal = positive(calculated.installedLedKwh);
  const newPercent = newNominal ? retained / newNominal * 100 : 0;
  const keepProfile = calculated.retainExistingFixedDimming === true;
  const pilot = calculated?.proposalPilot || {};
  const scopeRows = [];

  // Standard customer-facing scope must use the LIVE project's actual selling
  // price and connected point count; never attach a historical negotiation
  // reference (e.g. a prospective portfolio size) to other customer offers.
  const lcuQuantity = positive(calculated.lcuQuantity);
  if (calculated.cmsEnabled && lcuQuantity > 0) {
    const cmsTotal = positive(calculated.cmsRevenue);
    const cmsUnit = cmsTotal / lcuQuantity;
    scopeRows.push([it ? 'Canone CMS - prezzo di progetto' : 'CMS fee - project price', it
      ? `Tariffa impostata nel Business Case: ${fmt(cmsUnit, language)} EUR/punto luce/anno per ${fmt(lcuQuantity, language, 0)} punti (${fmt(cmsTotal, language)} EUR/anno). Altri servizi eventualmente separati.`
      : `Business Case price: ${fmt(cmsUnit, language)} EUR/lighting point/year for ${fmt(lcuQuantity, language, 0)} points (${fmt(cmsTotal, language)} EUR/year). Other services, if any, are separate.`]);
  }

  // A no-charge configuration statement is safe only when the calculation
  // actually contains zero implementation CAPEX, not merely an old pilot flag.
  if (calculated.smartEnabled && lcuQuantity > 0 && positive(calculated.implementationCapex) < 0.000001) {
    scopeRows.push([it ? 'Configurazione LCU' : 'LCU configuration', it
      ? 'Nessun addebito separato per la configurazione LCU: 0 EUR/nodo. La posa e le altre attivita seguono le voci CAPEX effettivamente indicate.'
      : 'No separate LCU configuration charge: EUR 0/node. Installation and other services follow the CAPEX lines actually quoted.']);
  }

  if (pilot.powerAidOptionalAddOn && calculated.powerAidEnabled) {
    scopeRows.push([it ? 'Attivazione Adaptive Dimming' : 'Adaptive Dimming activation', it
      ? "Servizio aggiuntivo attivabile anche dopo LED/CMS. Lo scenario attuale include risparmi e acconti AD dall'anno 1; attivazione successiva richiede ricalcolo."
      : 'Optional add-on also available after LED/CMS. The current scenario includes AD savings and advances from year 1; later activation requires recalculation.']);
  }

  const originalProfile = it
    ? `Profilo configurato già incluso nel consumo di riferimento: ${fmt(existingSaving, language, 0)} kWh/anno (${fmt(existingPercent, language)}% del consumo nominale esistente). Non attribuito a VIMALUX; da confermare in sito.`
    : `Existing schedule already included in baseline: ${fmt(existingSaving, language, 0)} kWh/year (${fmt(existingPercent, language)}% of existing nominal consumption). Not credited to VIMALUX; verify on site.`;
  const retainedProfile = keepProfile
    ? (it
      ? `Mantenuto sui nuovi LED assumendo orari e percentuali di carico invariati: ${fmt(retained, language, 0)} kWh/anno (${fmt(newPercent, language)}% del nuovo consumo nominale, calcolato dalle potenze LED configurate). Non e un risparmio extra da sommare. Verificare driver e conformita illuminotecnica.`
      : `Retained on new LEDs assuming the same schedule and load percentage: ${fmt(retained, language, 0)} kWh/year (${fmt(newPercent, language)}% of new nominal use, recalculated from configured LED wattages). Not an extra saving to add. Verify drivers and lighting compliance.`)
    : (it
      ? 'Non mantenuto nel calcolo: possibile effetto peggiorativo sul confronto. Verificare se il nuovo driver puo riprodurre il profilo.'
      : 'Not retained in this calculation: comparison may disadvantage new LEDs. Verify that the new driver can reproduce the schedule.');

  return {
    led: `${upgrades} ${it ? 'punti luce' : 'lighting points'}`,
    connected: `${connected} ${it ? 'punti luce Smart' : 'Smart lighting points'}`,
    adaptive: calculated.powerAidEnabled ? 'Adaptive Dimming' : (it
      ? 'Non incluso nella presente proposta. Eventuale servizio aggiuntivo da valutare separatamente.'
      : 'Not included in this proposal. Optional additional service to be assessed separately.'),
    scopeRows,
    // Preserve the established internal name for existing report consumers.
    pilotRows: scopeRows,
    adaptiveNoteRows: calculated.powerAidEnabled ? [[it ? 'PowerAiD - risparmio incrementale' : 'PowerAiD - incremental saving', it
      ? 'Stima aggiuntiva calcolata dopo LED, eventuale profilo fisso e CLO. Regolazione adattiva sul traffico reale, previa validazione illuminotecnica e dei dati.'
      : 'Additional saving estimated after LED, any fixed schedule and CLO. Traffic-adaptive control subject to photometric design and field-data validation.']] : [],
    existingDimmingRows: existingSaving > 0 ? [
      [it ? 'Dimmerazione fissa esistente' : 'Existing fixed dimming', originalProfile],
      [it ? 'Profilo fisso dopo upgrade LED' : 'Fixed profile on upgraded LEDs', retainedProfile],
    ] : [],
  };
}
