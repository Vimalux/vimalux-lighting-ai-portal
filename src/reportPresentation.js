import { projectWithPartnerEquipmentCosts } from "./partnerEquipment.js";

export const PDF_FONT = "helvetica";

const safeNumber = (value) => Number.isFinite(Number(value)) ? Number(value) : 0;

export function reportNumber(value, digits = 0, lang = "en") {
  const locale = { it: "it-IT", en: "en-GB", es: "es-ES", da: "da-DK" }[lang] || "en-GB";
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
    useGrouping: true,
  }).format(safeNumber(value)).replace(/\u00a0|\u202f/g, " ");
}

export function reportMoney(value, lang = "en") {
  const amount = safeNumber(value);
  const formatted = reportNumber(Math.abs(amount) < 0.5 ? 0 : amount, 0, lang);
  return ["it", "es", "da"].includes(lang) ? `${formatted} €` : `€${formatted}`;
}

export function pdfSafeText(value) {
  return String(value ?? "")
    .replace(/[→⇒➜➝]/g, "-")
    .replace(/[–—]/g, "-")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[•·]/g, "|")
    .replace(/×/g, "x")
    .replace(/CO₂/g, "CO2")
    .normalize("NFKC");
}

export function alignedTable(alignments = {}) {
  const columnStyles = {};
  Object.entries(alignments).forEach(([index, halign]) => {
    columnStyles[index] = { ...(columnStyles[index] || {}), halign };
  });

  return {
    columnStyles,
    didParseCell(data) {
      const alignment = alignments[data.column.index];
      if (alignment) data.cell.styles.halign = alignment;
    },
  };
}

export function mergeTableHooks(...hooks) {
  return (data) => {
    hooks.filter(Boolean).forEach((hook) => hook(data));
  };
}

export function needsNewPdfPage(currentY, requiredHeight, footerStartY = 278, safetyGap = 6) {
  return safeNumber(currentY) + Math.max(0, safeNumber(requiredHeight)) > footerStartY - safetyGap;
}

export function buildCustomerCapexRows(project, totalCapex, lang = "en", expectedAdditionalCapex = null, tolerance = 1) {
  const it = lang === "it";
  // Keep proposal validation on the same normalized project used by the
  // Business Case engine. Partner equipment is stored under Solution and is
  // converted here to the same virtual Additional Costs used in calculation.
  const normalizedProject = projectWithPartnerEquipmentCosts(project);
  const normalizedAdditionalCosts = Array.isArray(normalizedProject?.additionalCosts)
    ? normalizedProject.additionalCosts
    : (Array.isArray(project?.additionalCosts) ? project.additionalCosts : []);
  const additions = normalizedAdditionalCosts
    .filter((item) => String(item?.costType || "capex").toLowerCase() === "capex")
    .map((item) => {
      const quantity = Math.max(0, safeNumber(item?.quantity));
      const unitSalesPrice = Math.max(0, safeNumber(item?.unitSalesPrice));
      return {
        ...item,
        quantity,
        unitSalesPrice,
        total: quantity * unitSalesPrice,
      };
    })
    .filter((item) => item.quantity > 0 && (item.total > 0
      || (item.unitSalesPrice === 0 && String(item.description || "").trim().length > 0)));

  const additionsTotal = additions.reduce((sum, item) => sum + item.total, 0);
  if (expectedAdditionalCapex != null && Number.isFinite(Number(expectedAdditionalCapex)) && Math.abs(additionsTotal - Number(expectedAdditionalCapex)) > tolerance) {
    throw new Error(`Additional CAPEX does not reconcile with Business Case summary: ${additionsTotal} vs ${Number(expectedAdditionalCapex)}.`);
  }

  const numericTotalCapex = Math.max(0, safeNumber(totalCapex));
  const baseCapex = numericTotalCapex - additionsTotal;
  if (baseCapex < -tolerance) {
    throw new Error(`Customer CAPEX breakdown exceeds total CAPEX by ${Math.abs(baseCapex).toFixed(2)}.`);
  }

  const rows = [];
  if (baseCapex > tolerance) {
    rows.push([
      it ? "Fornitura base LED / Smart / logistica e voci standard" : "Base LED / Smart / logistics and standard items",
      "",
      "",
      "",
      reportMoney(baseCapex, lang),
    ]);
  }

  additions.forEach((item) => {
    const description = pdfSafeText(String(item.description || item.note || (it ? "Voce aggiuntiva" : "Additional item")).trim());
    const unit = pdfSafeText(String(item.unit || "").trim());
    rows.push([
      description,
      reportNumber(item.quantity, 0, lang),
      unit,
      reportMoney(item.unitSalesPrice, lang),
      reportMoney(item.total, lang),
    ]);
  });

  rows.push([
    it ? "CAPEX totale" : "Total CAPEX",
    "",
    "",
    "",
    reportMoney(numericTotalCapex, lang),
  ]);
  return { rows, additionsCount: additions.length, additionsTotal, baseCapex: Math.max(0, baseCapex) };
}
