import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { ADMIN_VIEWS, navigationKey, readNavigation, writeNavigation } from "./navigationState.js";

test("Hybrid comparison is an allowed, persistable administrator route", () => {
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  const key = navigationKey("admin", "BC-777332");
  assert.equal(ADMIN_VIEWS.has("hybridComparison"), true);
  writeNavigation(storage, key, "hybridComparison", ADMIN_VIEWS);
  assert.equal(readNavigation(storage, key, ADMIN_VIEWS), "hybridComparison");
  assert.equal(readNavigation(storage, navigationKey("admin", "other-case"), ADMIN_VIEWS), "customer");
});

test("Hybrid comparison menu and standalone view are reachable through agent and admin navigation", () => {
  const app = fs.readFileSync(new URL("./App.jsx", import.meta.url), "utf8");
  const nav = fs.readFileSync(new URL("./usePersistentNavigation.js", import.meta.url), "utf8");
  assert.match(app, /const agentAllowedViews = new Set\(\[\.\.\.agentWorkflow\.map\(\(\[id\]\) => id\), "projects", "hybridComparison"\]\)/);
  assert.match(app, /allowedViews: isAgent \? agentAllowedViews : ADMIN_VIEWS/);
  assert.match(app, /data-intelligence-view="hybridComparison"/);
  assert.match(app, /onClick=\{\(\) => setView\("hybridComparison"\)\}/);
  assert.match(app, /view === "hybridComparison" &&/);
  assert.match(app, /<HybridComparisonPanel p=\{project\}/);
  assert.match(nav, /if \(!current\.allowedViews\.has\(value\)\) return;/);
  assert.match(nav, /allowedViews\.has\(candidate\)/);
});

test("Other page routes remain available to prevent navigation regressions", () => {
  for (const view of ["existing", "solution", "report", "projects", "catalogue", "admin", "internalReport"]) {
    assert.equal(ADMIN_VIEWS.has(view), true, view);
  }
  assert.equal(ADMIN_VIEWS.has("unknownRoute"), false);
});
