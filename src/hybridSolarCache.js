// Project-scoped fallback for previously verified PVGIS municipality results.
// Never copy commercial Business Case data or guess a solar yield.
export function municipalityKey(value = "") {
  return String(value || "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/^(?:comune\s+di|comune|municipality\s+of|municipality)\s+/, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function validSolarSnapshot(location, now = Date.now()) {
  if (!location || !/PVGIS/i.test(String(location.solarSource || ""))) return false;
  const monthly = location.monthlyYieldKwhPerKwp;
  if (!Array.isArray(monthly) || monthly.length !== 12 || !monthly.every((v) => Number.isFinite(Number(v)) && Number(v) >= 0)) return false;
  const annual = monthly.reduce((sum, v) => sum + Number(v), 0);
  if (!(annual > 0) || Math.abs(annual - Number(location.annualYieldKwhPerKwp)) > 0.1) return false;
  if (!Number.isFinite(Number(location.latitude)) || !Number.isFinite(Number(location.longitude))) return false;
  const updated = Date.parse(location.calculatedAt || "");
  // PVGIS climatology changes only with new input datasets. Limit reuse to one year.
  if (!Number.isFinite(updated) || updated > now || now - updated > 365 * 86400000) return false;
  return true;
}

export function findSavedMunicipalitySolar(solarLocations = [], municipality = "", countryCode = "IT", now = Date.now()) {
  const requested = municipalityKey(municipality);
  if (!requested) return null;
  const matches = (solarLocations || []).filter((location) =>
    validSolarSnapshot(location, now) &&
    (!countryCode || String(location.countryCode || "").toUpperCase() === countryCode.toUpperCase()) &&
    [location.query, location.resolvedName].some((name) => municipalityKey(name) === requested),
  );
  matches.sort((a, b) => Date.parse(b.calculatedAt) - Date.parse(a.calculatedAt));
  if (!matches.length) return null;
  return {
    ...matches[0],
    solarLocationReuse: {
      mode: "previously-verified-PVGIS",
      sourceCalculatedAt: matches[0].calculatedAt,
      restoredAt: new Date(now).toISOString(),
    },
  };
}
