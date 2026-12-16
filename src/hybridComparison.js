import { calculateBusinessCase } from "./calculations.js";

const number = (value) => {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : 0;
};
const positive = (value) => Math.max(0, number(value));

export function hybridComparisonGroups(project = {}) {
  const products = new Map((project.catalogue?.led || []).map((product) => [product.id, product]));
  return (project.groups || [])
    .filter((group) => group?.upgradeSelected !== false && positive(group?.quantity) > 0 && products.get(group?.proposedProductId)?.hybrid)
    .map((group) => ({ group, hybridProduct: products.get(group.proposedProductId) }));
}

export function standardAlternatives(project = {}, hybridProduct = {}) {
  return (project.catalogue?.led || [])
    .filter((product) =>
      product?.active !== false && !product?.hybrid &&
      product?.productCategory === hybridProduct?.productCategory &&
      positive(product?.salesPrice) > 0
    )
    .sort((a, b) => Math.abs(positive(a.wattage) - positive(hybridProduct.wattage)) - Math.abs(positive(b.wattage) - positive(hybridProduct.wattage))
      || String(a.model || a.name || "").localeCompare(String(b.model || b.name || "")));
}

function incrementalNpv(capexPremium, annualGridSavingEUR, annualExtraMaintenanceEUR, project, options, years) {
  const discount = number(project.assumptions?.discountRate) / 100;
  const energyEscalation = number(project.assumptions?.energyEscalation) / 100;
  const maintenanceEscalation = number(project.assumptions?.opexEscalation) / 100;
  const replacementYear = Math.floor(positive(options.batteryReplacementYear));
  const replacementCostPerUnit = positive(options.batteryReplacementCostPerUnit);
  const hybridCount = hybridComparisonGroups(project).reduce((sum, { group }) => sum + positive(group.quantity), 0);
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
  const hybridGroups = hybridComparisonGroups(project);
  if (!hybridGroups.length) return { enabled: false, ready: false, issues: [], warnings: [] };
  const options = project.hybridComparison || {};
  const alternativeIds = options.alternativeProductIds || {};
  const products = new Map((project.catalogue?.led || []).map((item) => [item.id, item]));
  const issues = [];
  const warnings = [];
  const rows = [];

  for (const { group, hybridProduct } of hybridGroups) {
    const alternative = products.get(alternativeIds[group.id]);
    if (!alternative) {
      issues.push(`Selezionare un apparecchio Smart LED di rete per il gruppo "${group.name || group.id}".`);
      continue;
    }
    const compatible = standardAlternatives(project, hybridProduct).some((item) => item.id === alternative.id);
    if (!compatible) {
      issues.push(`Il prodotto alternativo del gruppo "${group.name || group.id}" non è un LED di rete compatibile e attivo.`);
      continue;
    }
    const hybridPrice = group.projectLedPrice == null ? positive(hybridProduct.salesPrice) : positive(group.projectLedPrice);
    const standardPrice = positive(alternative.salesPrice);
    if (!(hybridPrice > 0 && standardPrice > 0)) {
      issues.push(`Prezzo unitario mancante per il gruppo "${group.name || group.id}".`);
      continue;
    }
    if (positive(alternative.wattage) !== positive(hybridProduct.wattage)) {
      warnings.push(`Potenza nominale differente per "${group.name || group.id}" (${alternative.wattage} W rete / ${hybridProduct.wattage} W ibrido). Confermare la stessa fotometria e potenza di progetto.`);
    }
    rows.push({
      groupId: group.id,
      name: group.name || group.id,
      quantity: positive(group.quantity),
      standardProductId: alternative.id,
      standardProductName: alternative.model || alternative.name || alternative.id,
      hybridProductName: hybridProduct.model || hybridProduct.name || hybridProduct.id,
      projectWattage: positive(group.projectLedWattage) || positive(hybridProduct.wattage),
      standardPrice,
      hybridPrice,
      upfrontPremium: positive(group.quantity) * (hybridPrice - standardPrice),
    });
  }

  if (issues.length) return { enabled: true, ready: false, issues, warnings, rows };
  const baseHybridProject = {
    ...project,
    assumptions: { ...project.assumptions, officialOfferCapex: 0 },
  };
  const standardProject = {
    ...baseHybridProject,
    groups: (project.groups || []).map((group) => {
      const row = rows.find((item) => item.groupId === group.id);
      if (!row) return group;
      return { ...group, proposedProductId: row.standardProductId, projectLedWattage: row.projectWattage, projectLedPrice: null };
    }),
  };
  const standard = calculateBusinessCase(standardProject);
  const hybrid = calculateBusinessCase(baseHybridProject);
  const annualGridSavingKwh = Math.max(0, number(standard.finalKwh) - number(hybrid.finalKwh));
  const annualGridSavingEUR = annualGridSavingKwh * positive(project.assumptions?.energyPrice);
  const hybridCount = rows.reduce((sum, row) => sum + row.quantity, 0);
  const annualExtraMaintenanceEUR = hybridCount * positive(options.extraAnnualMaintenancePerUnit);
  const capexPremium = number(hybrid.totalCapex) - number(standard.totalCapex);
  const netAdditionalAnnualSavingEUR = annualGridSavingEUR - annualExtraMaintenanceEUR;
  const simpleExtraPayback = capexPremium <= 0 ? 0
    : netAdditionalAnnualSavingEUR > 0 ? capexPremium / netAdditionalAnnualSavingEUR : null;
  const pvReady = Boolean(hybrid.hybridSolar?.solarYieldKwhPerKwp > 0);
  if (!pvReady) issues.push("Calcolare prima la resa solare della località tramite Hybrid Solar / Beneficio.");
  if (positive(project.assumptions?.officialOfferCapex) > 0) {
    warnings.push("CAPEX ufficiale: il confronto usa esclusivamente i prezzi dei prodotti di catalogo e non modifica il preventivo ufficiale.");
  }
  if (positive(project.assumptions?.allInclusiveAnnualPayment) > 0 && project.assumptions?.dealType === "noleggio_operativo") {
    warnings.push("Canone all-inclusive fisso: l'NPV differenziale non rappresenta una revisione del contratto di noleggio.");
  }
  if (positive(options.batteryReplacementYear) > 0 !== (positive(options.batteryReplacementCostPerUnit) > 0)) {
    issues.push("Indicare sia l'anno sia il costo unitario di un'eventuale sostituzione delle batterie, oppure lasciare entrambi vuoti.");
  }
  const projections = [10, 15].map((years) => ({
    years,
    ...incrementalNpv(capexPremium, annualGridSavingEUR, annualExtraMaintenanceEUR, project, options, years),
  }));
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
    batteryIncludedAtPurchase: true,
    batteryFutureReplacementModelled: positive(options.batteryReplacementYear) > 0 && positive(options.batteryReplacementCostPerUnit) > 0,
    notes: {
      commonWattage: "La potenza di progetto e le impostazioni CLO/Adaptive sono identiche nello scenario rete e ibrido.",
      scope: "VAN marginale prima del finanziamento: differenza CAPEX iniziale e risparmio netto sui prelievi, con eventuali sostituzioni batteria configurate; non è il VAN contrattuale.",
      technology: "La parità illuminotecnica, la garanzia del sistema e la produzione invernale richiedono verifica tecnica.",
    },
  };
}
