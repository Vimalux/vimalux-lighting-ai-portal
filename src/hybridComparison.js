import { calculateBusinessCase } from "./calculations.js";

const number = (value) => {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : 0;
};
const positive = (value) => Math.max(0, number(value));

const productName = (product) => product?.model || product?.name || product?.id || "—";
const sameCategory = (a, b) => String(a?.productCategory || "OTHER") === String(b?.productCategory || "OTHER");

export function eligibleComparisonGroups(project = {}) {
  const products = new Map((project.catalogue?.led || []).map((product) => [product.id, product]));
  return (project.groups || [])
    .filter((group) => group?.upgradeSelected !== false && positive(group?.quantity) > 0 && products.has(group?.proposedProductId))
    .map((group) => ({ group, selectedProduct: products.get(group.proposedProductId) }));
}

// Retained for existing callers: the products currently assigned as Hybrid in the live Business Case.
export function hybridComparisonGroups(project = {}) {
  return eligibleComparisonGroups(project)
    .filter(({ selectedProduct }) => Boolean(selectedProduct?.hybrid))
    .map(({ group, selectedProduct }) => ({ group, hybridProduct: selectedProduct }));
}

export function standardAlternatives(project = {}, referenceProduct = {}) {
  return (project.catalogue?.led || [])
    .filter((product) =>
      product?.active !== false && !product?.hybrid && sameCategory(product, referenceProduct) &&
      positive(product?.salesPrice) > 0
    )
    .sort((a, b) => Math.abs(positive(a.wattage) - positive(referenceProduct.wattage)) - Math.abs(positive(b.wattage) - positive(referenceProduct.wattage))
      || productName(a).localeCompare(productName(b)));
}

export function hybridAlternatives(project = {}, referenceProduct = {}) {
  return (project.catalogue?.led || [])
    .filter((product) =>
      product?.active !== false && Boolean(product?.hybrid) && sameCategory(product, referenceProduct) &&
      positive(product?.salesPrice) > 0
    )
    .sort((a, b) => Math.abs(positive(a.wattage) - positive(referenceProduct.wattage)) - Math.abs(positive(b.wattage) - positive(referenceProduct.wattage))
      || productName(a).localeCompare(productName(b)));
}

// Builds A/B selection rows without changing the product currently assigned to any group.
// A = standard grid LED. B = Hybrid where chosen, otherwise exactly the same grid LED as A.
export function hybridComparisonSelectionRows(project = {}) {
  const options = project.hybridComparison || {};
  const alternativeIds = options.alternativeProductIds || {};
  const hybridIds = options.hybridProductIds || {};
  const byId = new Map((project.catalogue?.led || []).map((product) => [product.id, product]));
  return eligibleComparisonGroups(project).map(({ group, selectedProduct }) => {
    const baseHybrid = Boolean(selectedProduct.hybrid);
    const standardProduct = byId.get(alternativeIds[group.id]) || (baseHybrid ? null : selectedProduct);
    const hybridProduct = hybridIds[group.id] === "__same__" ? standardProduct : byId.get(hybridIds[group.id]) || (baseHybrid ? selectedProduct : standardProduct);
    const hybridSelected = Boolean(hybridProduct?.hybrid);
    // Comparison prices are independent of projectLedPrice. A historical manual
    // price is tied to the old Business Case selection and may belong to a prior
    // luminaire (e.g. MANTA €114 retained when changed to ENBY Hybrid €290).
    const originalProjectPrice = group.projectLedPrice == null ? null : positive(group.projectLedPrice);
    const projectWattage = positive(group.projectLedWattage) || positive(selectedProduct.wattage);
    const standardWattage = positive(options.standardWattages?.[group.id]) || (standardProduct?.id === selectedProduct.id ? projectWattage : positive(standardProduct?.wattage));
    const hybridIsSameAsA = Boolean(standardProduct && hybridProduct?.id === standardProduct.id);
    const hybridWattage = hybridIsSameAsA
      ? standardWattage
      : positive(options.hybridWattages?.[group.id]) || (hybridProduct?.id === selectedProduct.id ? projectWattage : positive(hybridProduct?.wattage));
    const customStandardPrice = options.standardPrices?.[group.id];
    const customHybridPrice = options.hybridPrices?.[group.id];
    const standardPrice = customStandardPrice == null ? positive(standardProduct?.salesPrice) : positive(customStandardPrice);
    const hybridPrice = hybridIsSameAsA
      ? standardPrice
      : customHybridPrice == null ? positive(hybridProduct?.salesPrice) : positive(customHybridPrice);
    return {
      group,
      groupId: group.id,
      name: group.name || group.id,
      quantity: positive(group.quantity),
      baseHybrid,
      selectedProduct,
      standardProduct,
      hybridProduct,
      standardProductId: standardProduct?.id || "",
      hybridProductId: hybridProduct?.id || "",
      standardProductName: productName(standardProduct),
      hybridProductName: productName(hybridProduct),
      hybridSelected,
      standardPrice,
      hybridPrice,
      originalProjectPrice,
      projectWattage,
      standardWattage,
      hybridWattage,
      upfrontPremium: positive(group.quantity) * (hybridPrice - standardPrice),
    };
  });
}

function incrementalNpv(capexPremium, annualGridSavingEUR, annualExtraMaintenanceEUR, project, options, years, hybridCount) {
  const discount = number(project.assumptions?.discountRate) / 100;
  const energyEscalation = number(project.assumptions?.energyEscalation) / 100;
  const maintenanceEscalation = number(project.assumptions?.opexEscalation) / 100;
  const replacementYear = Math.floor(positive(options.batteryReplacementYear));
  const replacementCostPerUnit = positive(options.batteryReplacementCostPerUnit);
  let npv = -capexPremium;
  const rows = [];
  let cumulative = -capexPremium;
  for (let year = 1; year <= years; year += 1) {
    const solarSaving = annualGridSavingEUR * Math.pow(1 + energyEscalation, year - 1);
    const extraMaintenance = annualExtraMaintenanceEUR * Math.pow(1 + maintenanceEscalation, year - 1);
    const batteryRenewal = year === replacementYear ? replacementCostPerUnit * hybridCount : 0;
    const netDifference = solarSaving - extraMaintenance - batteryRenewal;
    cumulative += netDifference;
    npv += netDifference / Math.pow(1 + discount, year);
    rows.push({ year, solarSaving, extraMaintenance, batteryRenewal, netDifference, cumulative });
  }
  return { npv, cashFlowRows: rows };
}

export function compareHybridSolutions(project = {}) {
  const rows = hybridComparisonSelectionRows(project);
  if (!rows.length) return { enabled: false, ready: false, issues: [], warnings: [], rows: [] };
  const options = project.hybridComparison || {};
  const issues = [];
  const warnings = [];
  const hybridCount = rows.filter((row) => row.hybridSelected).reduce((sum, row) => sum + row.quantity, 0);

  for (const row of rows) {
    if (row.baseHybrid && row.originalProjectPrice != null &&
        Math.abs(row.originalProjectPrice - positive(row.selectedProduct.salesPrice)) > 0.01) {
      warnings.push(`Business Case originale: "${row.name}" ha prezzo unitario ${row.originalProjectPrice} € diverso dal catalogo Hybrid (${positive(row.selectedProduct.salesPrice)} €). Verificare il prezzo del progetto originale prima di inviarlo al cliente; il confronto A/B usa prezzi autonomi.`);
    }
    if (!row.standardProduct) {
      issues.push(`Selezionare un apparecchio Smart LED di rete per il gruppo "${row.name}".`);
      continue;
    }
    if (!row.standardProductId || row.standardProduct.hybrid ||
        !sameCategory(row.standardProduct, row.selectedProduct) ||
        (row.standardProduct.id !== row.selectedProduct.id &&
         !standardAlternatives(project, row.selectedProduct).some((item) => item.id === row.standardProductId))) {
      issues.push(`Il prodotto LED di rete per "${row.name}" non è compatibile o attivo.`);
      continue;
    }
    if (!row.hybridProduct || !sameCategory(row.hybridProduct, row.selectedProduct) ||
        (row.hybridSelected && row.hybridProduct.id !== row.selectedProduct.id &&
         !hybridAlternatives(project, row.selectedProduct).some((item) => item.id === row.hybridProductId))) {
      issues.push(`Il prodotto Hybrid scelto per "${row.name}" non è compatibile o attivo.`);
      continue;
    }
    if (!(row.standardPrice > 0 && row.hybridPrice > 0)) {
      issues.push(`Prezzo unitario mancante per "${row.name}".`);
      continue;
    }
    if (row.hybridSelected && row.standardWattage !== row.hybridWattage) {
      warnings.push(`Potenza di esercizio diversa per "${row.name}" (${row.standardWattage} W rete / ${row.hybridWattage} W ibrido). Il consumo dei due scenari è calcolato separatamente; confermare equivalenza fotometrica.`);
    }
  }
  if (!hybridCount) issues.push("Selezionare almeno un prodotto Hybrid nella colonna B per confrontare le due soluzioni.");
  if (issues.length) return { enabled: true, ready: false, issues, warnings, rows, hybridCount };

  const assumptions = { ...project.assumptions, officialOfferCapex: 0 };
  const standardGroups = (project.groups || []).map((group) => {
    const row = rows.find((item) => item.groupId === group.id);
    if (!row) return group;
    return {
      ...group, proposedProductId: row.standardProductId,
      projectLedWattage: row.standardWattage,
      projectLedPrice: row.standardPrice,
      projectLedPriceProductId: row.standardProductId,
    };
  });
  const hybridGroups = (project.groups || []).map((group) => {
    const row = rows.find((item) => item.groupId === group.id);
    if (!row) return group;
    return {
      ...group, proposedProductId: row.hybridProductId,
      projectLedWattage: row.hybridWattage,
      projectLedPrice: row.hybridPrice,
      projectLedPriceProductId: row.hybridProductId,
    };
  });
  const standardProject = { ...project, assumptions, groups: standardGroups };
  const hybridProject = { ...project, assumptions, groups: hybridGroups };
  const standard = calculateBusinessCase(standardProject);
  const hybrid = calculateBusinessCase(hybridProject);

  // Signed difference matters: a poorly matched hybrid may consume MORE grid power.
  const annualGridSavingKwh = number(standard.finalKwh) - number(hybrid.finalKwh);
  const annualGridSavingEUR = annualGridSavingKwh * positive(project.assumptions?.energyPrice);
  const annualExtraMaintenanceEUR = hybridCount * positive(options.extraAnnualMaintenancePerUnit);
  const capexPremium = number(hybrid.totalCapex) - number(standard.totalCapex);
  const netAdditionalAnnualSavingEUR = annualGridSavingEUR - annualExtraMaintenanceEUR;
  const simpleExtraPayback = capexPremium <= 0 ? 0
    : netAdditionalAnnualSavingEUR > 0 ? capexPremium / netAdditionalAnnualSavingEUR : null;
  if (!(hybrid.hybridSolar?.solarYieldKwhPerKwp > 0)) {
    issues.push("Calcolare prima la resa solare della località tramite Hybrid Solar / Beneficio.");
  }
  if (positive(project.assumptions?.officialOfferCapex) > 0) {
    warnings.push("CAPEX ufficiale: il confronto usa esclusivamente i prezzi dei prodotti di catalogo e non modifica il preventivo ufficiale.");
  }
  if (positive(project.assumptions?.allInclusiveAnnualPayment) > 0 && project.assumptions?.dealType === "noleggio_operativo") {
    warnings.push("Canone all-inclusive fisso: l'NPV differenziale non rappresenta una revisione del contratto di noleggio.");
  }
  const projectYears = Math.max(1, Math.min(30, Math.round(positive(project.assumptions?.serviceAgreementPeriod) || positive(project.assumptions?.analysisPeriod) || 10)));
  const batteryExpectedLifeYears = positive(options.batteryExpectedLifeYears);
  const batteryWarrantyYears = positive(options.batteryWarrantyYears);
  const batteryReplacementYear = Math.floor(positive(options.batteryReplacementYear));
  const batteryReplacementCostPerUnit = positive(options.batteryReplacementCostPerUnit);
  if (Boolean(batteryReplacementYear) !== Boolean(batteryReplacementCostPerUnit)) {
    issues.push("Indicare sia l'anno sia il costo unitario di un'eventuale sostituzione delle batterie, oppure lasciare entrambi vuoti.");
  }
  if (batteryExpectedLifeYears > 0 && batteryExpectedLifeYears < projectYears && !batteryReplacementYear) {
    issues.push(`La vita utile batteria indicata (${batteryExpectedLifeYears} anni) è inferiore alla durata del progetto (${projectYears} anni): indicare anno e costo della sostituzione prima di esportare il confronto.`);
  }
  if (!batteryExpectedLifeYears) warnings.push("Vita utile batteria non documentata: VAN preliminare, verificare la durata con il fornitore.");
  if (!batteryWarrantyYears) warnings.push("Garanzia batteria non documentata: verificare copertura e condizioni con il fornitore.");
  if (batteryReplacementYear && batteryExpectedLifeYears && batteryReplacementYear > batteryExpectedLifeYears) {
    warnings.push("La sostituzione batteria è prevista dopo la vita utile attesa: verificare il piano di manutenzione.");
  }
  const projectionYears = [...new Set([projectYears, 10, 15])];
  const projections = projectionYears.map((years) => ({
    years,
    ...incrementalNpv(capexPremium, annualGridSavingEUR, annualExtraMaintenanceEUR, project, options, years, hybridCount),
  }));
  const projectProjection = projections.find((item) => item.years === projectYears);
  return {
    enabled: true,
    ready: issues.length === 0,
    issues,
    warnings,
    rows,
    hybridCount,
    totalLuminaires: number(hybrid.totalQuantity),
    standard,
    hybrid,
    capexPremium,
    annualGridSavingKwh,
    annualGridSavingEUR,
    annualExtraMaintenanceEUR,
    netAdditionalAnnualSavingEUR,
    simpleExtraPayback,
    projections,
    projectYears,
    projectProjection,
    batteryExpectedLifeYears,
    batteryWarrantyYears,
    batteryIncludedAtPurchase: true,
    batteryFutureReplacementModelled: positive(options.batteryReplacementYear) > 0 && positive(options.batteryReplacementCostPerUnit) > 0,
    notes: {
      commonWattage: "CLO e Adaptive restano identici. Le potenze effettive A/B possono differire e sono indicate nel confronto.",
      scope: "VAN marginale prima del finanziamento: differenza CAPEX iniziale e risparmio netto sui prelievi, con eventuali sostituzioni batteria configurate; non è il VAN contrattuale.",
      technology: "La parità illuminotecnica, la garanzia del sistema e la produzione invernale richiedono verifica tecnica.",
    },
  };
}
