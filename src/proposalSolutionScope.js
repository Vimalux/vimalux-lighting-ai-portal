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
  const locale = { it: 'it-IT', en: 'en-GB', es: 'es-ES', da: 'da-DK' }[language] || 'en-GB';
  const percent = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(reduction);
  return {
    led: `${upgrades} ${it ? 'punti luce' : 'lighting points'}`,
    connected: `${connected} ${it ? 'punti luce Smart' : 'Smart lighting points'}`,
    adaptive: calculated.powerAidEnabled ? 'Adaptive Dimming' : (it
      ? 'Non incluso nella presente proposta. Eventuale servizio aggiuntivo da valutare separatamente.'
      : 'Not included in this proposal. Optional additional service to be assessed separately.'),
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
