import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { findSavedMunicipalitySolar, municipalityKey, validSolarSnapshot } from "./hybridSolarCache.js";
import handler from "../api/hybrid-solar.js";

const now = Date.parse("2026-12-16T13:49:00+01:00");
const location = {
  query: "GUARDIA SANFRAMONDI",
  resolvedName: "Guardia Sanframondi",
  countryCode: "IT",
  latitude: 41.2564,
  longitude: 14.59851,
  monthlyYieldKwhPerKwp: [46.05, 60.59, 95.08, 124.5, 150.2, 166.31, 180.38, 158.96, 114.4, 83.85, 50.07, 42.15],
  annualYieldKwhPerKwp: 1272.54,
  solarSource: "European Commission JRC PVGIS 5.3 PVcalc",
  calculatedAt: "2026-11-24T12:23:48.564Z",
};

test("Guardia Sanframondi previously saved PVGIS data are reused only on exact municipality", () => {
  assert.equal(municipalityKey("Comune di GUARDIA SANFRAMONDI"), "guardia sanframondi");
  assert.equal(validSolarSnapshot(location, now), true);
  const restored = findSavedMunicipalitySolar([location], "Guardia Sanframondi", "IT", now);
  assert.equal(restored.annualYieldKwhPerKwp, 1272.54);
  assert.equal(restored.solarLocationReuse.mode, "previously-verified-PVGIS");
  assert.equal(restored.solarLocationReuse.sourceCalculatedAt, location.calculatedAt);
  assert.equal(restored.solarSource, location.solarSource);
  assert.equal(location.solarLocationReuse, undefined);
  assert.equal(findSavedMunicipalitySolar([location], "Guardia San Martino", "IT", now), null);
  assert.equal(findSavedMunicipalitySolar([location], "Guardia Sanframondi", "DK", now), null);
});

test("Outdated or inconsistent PVGIS data are never silently reused", () => {
  assert.equal(validSolarSnapshot({ ...location, calculatedAt: "2024-01-01T00:00:00Z" }, now), false);
  assert.equal(validSolarSnapshot({ ...location, monthlyYieldKwhPerKwp: Array(12).fill(0) }, now), false);
  assert.equal(validSolarSnapshot({ ...location, annualYieldKwhPerKwp: 2000 }, now), false);
  assert.equal(validSolarSnapshot({ ...location, solarSource: "Manual" }, now), false);
  assert.equal(validSolarSnapshot({ ...location, solarSource: "Manual" }, now), false);
});

test("Solution UI offers verified PVGIS fallback without making the master catalogue project-specific", () => {
  const component = fs.readFileSync(new URL("./HybridSummary.jsx", import.meta.url), "utf8");
  const app = fs.readFileSync(new URL("./App.jsx", import.meta.url), "utf8");
  assert.match(component, /findSavedMunicipalitySolar\(knownSolarLocations, municipality, countryCode\)/);
  assert.match(component, /setSolarWarning/);
  assert.match(component, /solarLocationReuse/);
  assert.match(app, /knownSolarLocations={projects\.map/);
});

test("API returns identifiable geocoding source on network failure instead of opaque fetch failed", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => { const error = new TypeError("fetch failed"); error.cause = { code: "ENETUNREACH" }; throw error; };
  const response = {
    code: 0, body: null, headers: {},
    setHeader(name, value) { this.headers[name] = value; return this; },
    status(code) { this.code = code; return this; },
    json(value) { this.body = value; return this; },
  };
  const originalError = console.error;
  console.error = () => {};
  try {
    await handler({ method: "GET", query: { municipality: "GUARDIA SANFRAMONDI" } }, response);
    assert.equal(response.code, 502);
    assert.equal(response.body.provider, "geocoding");
    assert.equal(response.body.code, "ENETUNREACH");
    assert.match(response.body.error, /Open-Meteo Geocoding is temporarily unreachable/);
  } finally {
    globalThis.fetch = originalFetch;
    console.error = originalError;
  }
});
