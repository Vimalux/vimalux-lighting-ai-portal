// Fail-safe binding between a selected luminaire and its project-level unit price.
// A manual override is valid for one product ID only. Legacy Hybrid overrides
// with no binding and a different catalogue price must be reconfirmed.
const finite = (value) => {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (value === null || value === undefined || String(value).trim() === "") return null;
  const parsed = Number(String(value).trim().replace(",", "."));
  return Number.isFinite(parsed) ? parsed : null;
};
const isHybrid = (product) => product?.hybrid === true || String(product?.hybrid).toLowerCase() === "true";

export function changeGroupLuminaire(group, product) {
  if (!product?.id) return group;
  if (String(group.proposedProductId || "") === String(product.id)) {
    return { ...group, proposedProductId: product.id, projectLedWattage: product.wattage ?? null };
  }
  return {
    ...group,
    proposedProductId: product.id,
    projectLedWattage: product.wattage ?? null,
    projectLedPrice: null,
    projectLedPriceProductId: null,
  };
}

export function assignGroupUnitPrice(group, price) {
  const numeric = finite(price);
  if (price !== "" && price != null && (numeric == null || numeric < 0)) {
    throw new Error("Project unit price must be a non-negative number.");
  }
  return {
    ...group,
    projectLedPrice: numeric,
    projectLedPriceProductId: numeric == null ? null : group.proposedProductId,
  };
}

export function unitPriceRisk(group, product) {
  if (group?.upgradeSelected === false || group?.projectLedPrice == null || !product?.id) return null;
  const override = finite(group.projectLedPrice);
  const catalogue = finite(product.salesPrice);
  const boundId = group.projectLedPriceProductId;
  if (override == null || override < 0) return { reason: "invalid-price", override, catalogue };
  if (boundId && String(boundId) !== String(product.id)) {
    return { reason: "belongs-to-another-product", override, catalogue };
  }
  // Existing projects predate projectLedPriceProductId. A low Hybrid price
  // may be an intentional discount, but until explicitly confirmed we must
  // not present an unverified ROI or export the customer report.
  if (!boundId && isHybrid(product) && catalogue != null && Math.abs(override - catalogue) > 0.005) {
    return { reason: "unverified-legacy-hybrid-price", override, catalogue };
  }
  return null;
}

export function effectiveGroupUnitPrice(group, product) {
  const catalogue = Math.max(0, finite(product?.salesPrice) ?? 0);
  if (unitPriceRisk(group, product)) return catalogue;
  return Math.max(0, finite(group?.projectLedPrice) ?? catalogue);
}

export function unverifiedProductPrices(project) {
  const byId = new Map((project?.catalogue?.led || []).map((p) => [p.id, p]));
  const issues = [];
  for (const [index, group] of (project?.groups || []).entries()) {
    if (group?.upgradeSelected === false) continue;
    const product = byId.get(group.proposedProductId);
    const risk = unitPriceRisk(group, product);
    if (!risk) continue;
    issues.push({
      ...risk,
      index,
      groupId: group.id,
      groupName: group.name || `Group ${index + 1}`,
      productId: product.id,
      productName: product.model || product.name || product.id,
      quantity: finite(group.quantity) ?? 0,
    });
  }
  return issues;
}
