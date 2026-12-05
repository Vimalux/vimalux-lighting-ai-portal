import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { transformWithEsbuild } from "vite";

const app = await readFile(new URL("./App.jsx", import.meta.url), "utf8");
const route = app.match(/\{!isAgent && view === "partnerReports" && .*?\}\{view === "projects"/s)?.[0].replace(/\{view === "projects"$/, "");
assert.ok(route, "Partner report route must exist");
const source = `import React from ${JSON.stringify(import.meta.resolve("react"))};
const InvestorReportPanel = () => <div data-investor-report>Investor</div>;
const PartnerReports = () => <div data-existing-partner-reports>Partners</div>;
export default function Route({isAgent,view}) {
 const project={}, calculatedResult={}, activeSyncedProjects=[], syncedProject={}, money=()=>'';
 return <>${route}</>;
}`;
const { code } = await transformWithEsbuild(source, "InvestorReportRoute.jsx", { loader: "jsx", jsx: "transform" });
const { default: Route } = await import("data:text/javascript;base64," + Buffer.from(code).toString("base64"));
test("only internal partner reports route renders investor and existing partner reports", () => {
  const internal = renderToStaticMarkup(React.createElement(Route, { isAgent: false, view: "partnerReports" }));
  assert.match(internal, /data-investor-report/); assert.match(internal, /data-existing-partner-reports/);
  assert.equal(renderToStaticMarkup(React.createElement(Route, { isAgent: true, view: "partnerReports" })), "");
  assert.equal(renderToStaticMarkup(React.createElement(Route, { isAgent: false, view: "business" })), "");
  const business = app.slice(app.indexOf("function Business("), app.indexOf("function ", app.indexOf("function Business(") + 9));
  assert.ok(business.length); assert.doesNotMatch(business, /InvestorReportPanel/);
});
test("unresolved or non-admin authenticated profiles cannot render the investor route", () => {
  const expression = app.match(/const isAgent = (.*);/)?.[1];
  assert.ok(expression);
  const resolve = new Function("currentProfile", "supabaseConfigured", "session", `return ${expression}`);
  for (const profile of [null, undefined, {role:"agent"}, {role:"unknown"}]) {
    const isAgent = resolve(profile, true, {user:{id:"qa"}});
    assert.equal(isAgent, true);
    assert.equal(renderToStaticMarkup(React.createElement(Route, {isAgent,view:"partnerReports"})), "");
  }
});
