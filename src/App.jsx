import { customerCashMetrics, customerCashBasis, customerCashLabels } from "./customerCashPresentation.js";
import { CustomerEnergyBreakdown } from "./CustomerEnergyBreakdown.jsx";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { calculateBusinessCase, numberValue } from "./calculations.js";
import { defaultProject, loadProjects, migrateProject, uid, updateProjectPeriod } from "./model.js";
import { formatMoney, formatNumber, formatPercent, useT } from "./i18n.js";
import { sectionT } from "./uiSectionsCopy.js";
import { solutionT } from "./solutionCopy.js";
import { customerReportT } from "./customerReportCopy.js";
import { businessT } from "./businessCopy.js";
import { generateCustomerPdf } from "./report.js";
import {
  crmMetrics,
  formatProbabilityPoints,
  pipelineStageTotals,
  pipelineTotals,
} from "./crm.js";
import { cmsPartnerOptions, growthForecast, partnerTotals, partnerReportOptions, resolveAdaptiveDimmingPartner, resolveCmsPartner } from "./partners.js";
import { availableCmsProducts, changeCmsPartner, changeAdaptiveDimmingPartner, partnerDisplayText } from "./partnerRoles.js";
import PartnerEquipmentSelector from "./PartnerEquipmentSelector.jsx";
import { partnerEquipmentPricingRows } from "./partnerEquipment.js";
import { generatePartnerPdf } from "./partnerReport.js";
import CrmOpportunity from "./CrmOpportunity.jsx";
import AdditionalCostsCard from "./AdditionalCostsCard.jsx";
import CommercialApprovalPanel from "./CommercialApprovalPanel.jsx";
import WarrantySelector from "./WarrantySelector.jsx";
import ScenarioOptimizerPanel from "./ScenarioOptimizerPanel.jsx";
import AgentCustomerType from "./AgentCustomerType.jsx";
import ProjectComments from "./ProjectComments.jsx";
import InvestorReportPanel from "./InvestorReportPanel.jsx";
import { projectWithCustomerVatType } from "./customerVatProfile.js";
import VatSettings, { VatSummaryCard } from "./VatSettings.jsx";
import { applyWarrantyPricing } from "./warranty.js";
import { customerAnalysisResult } from "./vat.js";
import { publishActiveBusinessCaseResult } from "./liveBusinessCaseResult.js";
import CatalogueExtended from "./CatalogueExtended.jsx";
import HybridSummary from "./HybridSummary.jsx";
import HybridComparisonPanel from "./HybridComparisonPanel.jsx";
import { changeGroupLuminaire, assignGroupUnitPrice, unverifiedProductPrices } from "./productPriceGuard.js";
import ProcurementPanel from "./ProcurementPanel.jsx";
import { ACTIVE_PROJECT_KEY, PROJECTS_KEY, SOLAR_LOCATION_EVENT, clearAgentProjectCache, createRequestRevision, initialProjectId, migrateProjectNavigation, readAccountProjects, readActiveProject, reconcileHydration, rememberProject, stableProjectId, writeProjectCache, writeProjectRoute } from "./projectContext.js";
import { loadGlobalDefaults } from "./globalDefaultsApi.js";
import { canRefreshAgentPortfolio, hasNewAgentCloudData } from "./agentCloudRefresh.js";
import { setRuntimeProjectSnapshot } from "./runtimeProjectStore.js";
import { navigationKey, readNavigation } from "./navigationState.js";
import usePersistentNavigation from "./usePersistentNavigation.js";
import { ADMIN_VIEWS, findLinkedProject } from "./navigationState.js";
import { compatibleLedProducts } from "./productCatalogue.js";
import { isAgentViewAllowed, sanitizeAgentAdditionalCosts } from "./additionalCostsAccess.js";
import { syncBusinessCaseResult } from "./businessCaseSync.js";
import { mergeOpportunity, opportunityFromSearchParams } from "./opportunity.js";
import { createImportAudit, validateOpportunity } from "./opportunityImport.js";
import {
  buildImportedGroups,
  detectWorkbookType,
  guessLightingMapping,
  parseNoleggioWorkbook,
  parsePlannerWorkbook,
  readLightingWorkbook,
} from "./lightingImport.js";
import {
  deleteCloudProject,
  createOrOpenBusinessCase,
  getLinkedBusinessCaseId,
  loadBusinessCase,
  loadCloudState,
  loadCurrentProfile,
  saveCloudState,
  loadStagingCatalogue,
  stagingPreview,
  supabase,
  supabaseConfigured,
} from "./supabase.js";
import { isStableBusinessCaseLink } from "./businessCaseTransport.js";
import { markManualIdentityEdit } from "./manualIdentitySync.js";
import { dedupeProjects } from "./projectDeduplication.js";
import { isArchivedProject } from "./projectVisibility.js";
import { preferredProject, supersededByLabel } from "./projectSuccessor.js";
import { changedProjects } from "./projectAutosave.js";
import "./styles.css";
import "./business-case.css";
import "./disabled-fields.css";
import "./auth.css";
import "./import.css";
import "./importMode.css";
import "./commercial-approval.css";
import "./bulk.css";

const workflow = [
  ["customer", "customer"],
  ["existing", "existing"],
  ["solution", "solution"],
  ["additionalCosts", "additionalCosts"],
  ["pricing", "pricing"],
  ["assumptions", "assumptions"],
  ["business", "business"],
  ["report", "report"],
];
const agentWorkflow = workflow.filter(([id]) => id !== "pricing");
const agentAllowedViews = new Set([...agentWorkflow.map(([id]) => id), "projects", "hybridComparison"]);
const RATE_PROFILES = [
  { id: "municipality", label: "Municipality / Comune", annualRate: 4.8 },
  { id: "standard_eur", label: "Standard EUR", annualRate: 5.5 },
  { id: "noleggio", label: "Noleggio Operativo", annualRate: 6.2 },
  { id: "custom", label: "Custom / Manuale", annualRate: null },
];
const numeric = new Set([
  "quantity",
  "existingWattage",
  "existingSystemFactor",
  "existingDimmingPercent",
  "existingFullPowerHours",
  "existingReducedHours",
  "existingReducedLoadPercent",
  "projectLedWattage",
  "wattage",
  "lumen",
  "costPrice",
  "salesPrice",
  "implementationCost",
  "implementationSalesPrice",
  "annualCost",
  "annualSalesPrice",
  "gatewayQuantity",
  "antennaQuantity",
  "meterQuantity",
  "operatingHours",
  "energyPrice",
  "sapFactor",
  "mhFactor",
  "mercuryFactor",
  "co2KgPerKwh",
  "cloPercent",
  "powerAidPercent",
  "powerAidCustomerFeePercent",
  "powerAidSupplierSharePercent",
  "existingMaintenance",
  "newMaintenance",
  "serviceAgreementPeriod",
  "powerAidServicePeriod",
  "financingPeriod",
  "interestRate",
  "allInclusiveAnnualPayment",
  "upfrontPayment",
  "energyEscalation",
  "opexEscalation",
  "discountRate",
  "analysisPeriod",
  "freightCostPerLamp",
  "freightSalesPerLamp",
  "commissionPercent",
  "agent1CommissionPercent",
  "agent2CommissionPercent",
  "dutyCost",
  "warrantyReservePercent",
  "fundingCostPercent",
  "financeTransferFee",
  "otherDirectCosts",
  "minimumMarginPercent",
  "vatRecoverablePercent",
  "vatHardwarePercent",
  "vatDigitalPercent",
  "vatMaintenancePercent",
  "vatStructuralPercent",
  "closingProbability",
  "totalContractValue",
]);

export default function App() {
  const hadStoredProjects = useMemo(() => Boolean(localStorage.getItem("vimalux-intelligence-projects")), []);
  // A signed-in app starts from cloud state. In particular, agent Business Cases
  // must never hydrate from another browser session's persisted local projects.
  const initial = useMemo(() => stagingPreview ? loadProjects() : [], []);
  const emptyProject = useMemo(defaultProject, []);
  const [projects, setProjects] = useState(initial);
  const [activeId, setActiveId] = useState(() => initialProjectId(initial, window.location.search, stagingPreview ? readActiveProject(localStorage, "local") : ""));
  const [route, setRoute] = useState(window.location.search);
  const initialView = useMemo(() => new URLSearchParams(window.location.search).get("view"), []);
  const requests = useRef(createRequestRevision()).current;
  const projectsRef = useRef(projects);
  projectsRef.current = projects;
  const observedProjectsRef = useRef(initial);
  const pendingSaveRef = useRef(new Map());
  const saveQueueRef = useRef(Promise.resolve());
  const accountRef = useRef("");
  const [session, setSession] = useState(null);
  const [currentProfile, setCurrentProfile] = useState(stagingPreview ? { id: "staging-preview", role: "admin", email: "staging@vimalux.local", full_name: "Staging Preview" } : null);
  const [authReady, setAuthReady] = useState(stagingPreview || !supabaseConfigured);
  const [cloudReady, setCloudReady] = useState(stagingPreview || !supabaseConfigured);
  const [syncState, setSyncState] = useState(supabaseConfigured ? "connecting" : "local");
  const syncStateRef = useRef(syncState);
  syncStateRef.current = syncState;
  const [syncError, setSyncError] = useState("");
  const [syncRetry, setSyncRetry] = useState(0);
  const selectedProject = projects.find((p) => p.id === activeId);
  const project = selectedProject || emptyProject;
  const userId = session?.user?.id || "local";
  accountRef.current = userId;
  const roleVerified = currentProfile?.role === "admin" || currentProfile?.role === "agent";
  const isAgent = currentProfile?.role === "agent" || (supabaseConfigured && Boolean(session) && currentProfile?.role !== "admin");
  const isReadOnlyAgentProject = isAgent && project.crm?.agentAccessMode === "read_only";
  const visibleWorkflow = isAgent ? agentWorkflow : workflow;
  const [view, setStoredView] = usePersistentNavigation({
    ready: stagingPreview || !supabaseConfigured || Boolean(session && cloudReady && roleVerified),
    userId: session?.user?.id || "local",
    initialView,
    projectId: project.crm?.businessCaseRecordId || project.id,
    allowedViews: isAgent ? agentAllowedViews : ADMIN_VIEWS,
    persist: !isAgent,
  });
  const setView = (next) => {
    const value = typeof next === "function" ? next(view) : next;
    setStoredView(value, selectedProject ? stableProjectId(selectedProject) : undefined);
  };
  const activateProject = (target, nextView = "customer", replaceHistory = false) => {
    if (!target) return;
    requests.next();
    setSyncError("");
    setActiveId(target.id);
    setStoredView(nextView, stableProjectId(target));
    const search = writeProjectRoute(window, target, nextView, replaceHistory);
    if (!isAgent) rememberProject(localStorage, userId, target);
    setRoute(search);
  };
  useEffect(() => {
    const onPopState = () => {
      requests.next();
      const params = new URLSearchParams(window.location.search);
      const match = findLinkedProject(projectsRef.current, params.get("business_case_id"), params.get("opportunity_id"));
      setActiveId(match?.id || "");
      if (match) setStoredView(params.get("view") || readNavigation(localStorage, navigationKey(userId, stableProjectId(match)), isAgent ? agentAllowedViews : ADMIN_VIEWS), stableProjectId(match));
      setRoute(window.location.search);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [userId, isAgent]);
  useEffect(() => {
    if (!selectedProject || !cloudReady || !roleVerified) return;
    // React owns both header and route. Other runtimes only consume this context.
    writeProjectRoute(window, selectedProject, view);
    if (!isAgent) rememberProject(localStorage, userId, selectedProject);
  }, [selectedProject, view, cloudReady, roleVerified, userId]);
  const t = useT(project.language);
  useEffect(() => {
    const crmMode = view === "crm";
    document.title = crmMode ? "VIMALUX CRM" : "VIMALUX Intelligence";
    const favicon = document.querySelector('link[rel="icon"]');
    if (favicon) {
      favicon.setAttribute("href", crmMode ? "/favicon-crm.svg" : "/favicon-intelligence.svg");
      favicon.setAttribute("type", "image/svg+xml");
    }
  }, [view]);
  const calculatedResult = useMemo(() => calculateBusinessCase(applyWarrantyPricing(project)), [project]);
  const approvalResult = useMemo(() => customerAnalysisResult(calculatedResult), [calculatedResult]);
  const result = useMemo(() => ["business", "report"].includes(view) ? customerAnalysisResult(calculatedResult) : calculatedResult, [calculatedResult, view]);
  useEffect(() => {
    if (selectedProject && !isArchivedProject(selectedProject) && cloudReady && roleVerified) publishActiveBusinessCaseResult(project, calculatedResult, window.location.search);
  }, [project, calculatedResult, cloudReady, roleVerified]);
  const syncedProjects = useMemo(() => projects.map((item) => syncBusinessCaseResult(item, item.updatedAt || item.createdAt)), [projects]);
  const activeSyncedProjects = useMemo(() => syncedProjects.filter((item) => !isArchivedProject(item)), [syncedProjects]);
  const syncedProject = syncedProjects.find((item) => item.id === project.id) || syncBusinessCaseResult(project, project.updatedAt || project.createdAt);
  useEffect(() => {
    if (!roleVerified || !cloudReady) return;
    setRuntimeProjectSnapshot(projects, { agent: isAgent });
  }, [projects, isAgent, roleVerified, cloudReady]);
  useEffect(() => {
    if (!cloudReady || !roleVerified) return;
    // Agent data has exactly one durable source: the authenticated database.
    if (isAgent) return;
    const stored = writeProjectCache(localStorage, userId, projects);
    if (!stored) {
      setSyncError("Browser storage is unavailable. Keep this page open until cloud saving completes.");
      return;
    }
    setSyncError((current) => current === "Browser storage is unavailable. Keep this page open until cloud saving completes." ? "" : current);
  }, [projects, userId, cloudReady, roleVerified, isAgent]);
  useEffect(() => { if (isAgent && !isAgentViewAllowed(view, agentAllowedViews)) setView("customer"); }, [isAgent, view]);
  useEffect(() => {
    if (!stagingPreview) return;
    let active = true;
    setSyncState("loading");
    loadStagingCatalogue().then((catalogue) => {
      if (!active) return;
      if (catalogue) setProjects((current) => current.map((item) => migrateProject({ ...item, catalogue })));
      setCurrentProfile({ id: "staging-preview", role: "admin", email: "staging@vimalux.local", full_name: "Staging Preview" });
      setCloudReady(true);
      setSyncState("local");
      setSyncError("");
    }).catch((error) => {
      if (!active) return;
      setSyncError(`Staging catalogue: ${error.message}`);
      setSyncState("error");
    });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!supabaseConfigured || stagingPreview) return;
    let active = true, eventVersion = 0, previousUser = "";
    const accept = (next) => {
      if (!active) return;
      const nextUser = next?.user?.id || "";
      if (nextUser !== previousUser) {
        requests.next();
        accountRef.current = nextUser || "local";
        setCloudReady(false);
        setCurrentProfile(null);
        previousUser = nextUser;
      }
      setSession(next); setAuthReady(true);
    };
    supabase.auth.getSession().then(({ data }) => { if (eventVersion === 0) accept(data.session); });
    const { data } = supabase.auth.onAuthStateChange((_event, next) => { eventVersion++; accept(next); });
    return () => { active = false; data.subscription.unsubscribe(); };
  }, []);
  useEffect(() => {
    if (!supabaseConfigured || stagingPreview || !session) return;
    let active = true;
    const revision = requests.current();
    const baseline = projectsRef.current;
    setSyncState("loading");
    setCloudReady(false);
    Promise.all([loadCurrentProfile(), loadGlobalDefaults()])
      .then(async ([profile]) => {
        const agent = profile?.role === "agent";
        const locals = agent ? [] : readAccountProjects(localStorage, userId, hadStoredProjects ? loadProjects() : []);
        const rows = await loadCloudState(locals, !agent);
        return [rows, profile];
      }).then(([rows, profile]) => {
      if (!active) return;
      const migrated = rows.map(migrateProject);
      const merged = profile?.role === "agent"
        ? migrated
        : reconcileHydration(projectsRef.current, migrated, baseline);
      if (profile?.role === "agent") clearAgentProjectCache(localStorage, userId, migrated);
      // Switch legacy runtimes to the safe memory adapter before the agent UI
      // becomes visible, rather than waiting for the next React effect.
      setRuntimeProjectSnapshot(merged, { agent: profile?.role === "agent" });
      projectsRef.current = merged;
      observedProjectsRef.current = merged;
      pendingSaveRef.current.clear();
      setCurrentProfile(profile);
      setProjects(merged);
      if (requests.accepts(revision)) {
        const requestedId = initialProjectId(merged, window.location.search, profile?.role === "agent" ? "" : readActiveProject(localStorage, userId));
        const requestedProject = merged.find((item) => item.id === requestedId) || null;
        const preferred = preferredProject(merged, requestedProject);
        setActiveId(preferred?.id || requestedId);
        if (preferred && requestedProject && preferred.id !== requestedProject.id) {
          const requestedView = new URLSearchParams(window.location.search).get("view") || (profile?.role === "agent" ? "customer" : readNavigation(localStorage, navigationKey(userId, preferred.id), ADMIN_VIEWS));
          writeProjectRoute(window, preferred, requestedView || "customer", true);
          if (profile?.role !== "agent") rememberProject(localStorage, userId, preferred);
        }
      }
      setCloudReady(true);
      setSyncState("saved");
    }).catch((error) => { if (active) { setSyncError(error.message); setSyncState("error"); } });
    return () => { active = false; };
    // Token refresh is not a new account and must not replace an editable portfolio.
  }, [userId]);
  useEffect(() => {
    if (!supabaseConfigured || stagingPreview || !session || !cloudReady) return;

    const dirty = changedProjects(observedProjectsRef.current, projects)
      .filter((item) => !isArchivedProject(item));
    observedProjectsRef.current = projects;

    dirty.forEach((item) => pendingSaveRef.current.set(item.id, item));
    if (!pendingSaveRef.current.size) return;

    const savingUser = userId;
    setSyncState("saving");
    const timer = setTimeout(() => {
      const batch = [...pendingSaveRef.current.values()];
      pendingSaveRef.current.clear();

      saveQueueRef.current = saveQueueRef.current
        .catch(() => {})
        .then(() => saveCloudState(batch))
        .then((promotions = []) => {
          if (accountRef.current !== savingUser) return;
          if (promotions.length) {
            if (!isAgent) promotions.forEach(({ legacyId, caseId }) => migrateProjectNavigation(localStorage, userId, legacyId, caseId, ADMIN_VIEWS));
            setProjects((current) => dedupeProjects(current.map((item) => {
              const promotion = promotions.find((entry) => entry.legacyId === item.id);
              if (!promotion) return item;
              return {
                ...item,
                id: promotion.caseId,
                crm: {
                  ...(item.crm || {}),
                  legacyIntelligenceId: item.crm?.legacyIntelligenceId || item.id,
                  businessCaseRecordId: promotion.caseId,
                  agentId: item.crm?.agentId || (isAgent ? userId : ""),
                  agentAccessMode: item.crm?.agentAccessMode || (isAgent ? "owner" : ""),
                },
              };
            })));
            setActiveId((current) => promotions.find((entry) => entry.legacyId === current)?.caseId || current);
          }
          setSyncState(pendingSaveRef.current.size ? "saving" : "saved");
          setSyncError("");
        })
        .catch((error) => {
          if (accountRef.current !== savingUser) return;
          // Keep the latest in-memory version queued so the next edit retries it.
          batch.forEach((savedProject) => {
            const latest = projectsRef.current.find((item) =>
              item.id === savedProject.id
              || item.crm?.legacyIntelligenceId === savedProject.id
              || item.crm?.businessCaseRecordId === savedProject.id
            );
            if (latest && !isArchivedProject(latest)) pendingSaveRef.current.set(latest.id, latest);
          });
          setSyncState("error");
          setSyncError(error.message);
        });
    }, 800);

    return () => clearTimeout(timer);
  }, [projects, userId, cloudReady, session, isAgent, syncRetry]);
  useEffect(() => {
    if (!isAgent || !["saving", "error"].includes(syncState)) return;
    const warnUnsaved = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warnUnsaved);
    return () => window.removeEventListener("beforeunload", warnUnsaved);
  }, [isAgent, syncState]);
  useEffect(() => {
    if (!isAgent) return;
    const retry = () => setSyncRetry((version) => version + 1);
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, [isAgent]);
  useEffect(() => {
    if (!isAgent || !cloudReady || !roleVerified || !session || stagingPreview) return;
    let active = true;
    let inFlight = false;
    const savingUser = userId;
    const refresh = async () => {
      if (!active || inFlight || document.hidden) return;
      const editing = document.activeElement?.matches?.("main input, main textarea, main select, main [contenteditable]") || false;
      const before = projectsRef.current;
      if (!canRefreshAgentPortfolio({
        syncState: syncStateRef.current,
        pendingSaveCount: pendingSaveRef.current.size,
        observed: observedProjectsRef.current,
        current: before,
        editing,
      })) return;
      inFlight = true;
      try {
        // A pending save from this account must settle before reading back
        // database state. A failed save keeps syncState=error and prevents the
        // refresh from destroying the agent's unsaved work.
        await saveQueueRef.current.catch(() => {});
        if (!active || accountRef.current !== savingUser || syncStateRef.current !== "saved") return;
        await loadGlobalDefaults();
        const cloud = (await loadCloudState([], false)).map(migrateProject);
        if (!active || accountRef.current !== savingUser || projectsRef.current !== before) return;
        const stillEditing = document.activeElement?.matches?.("main input, main textarea, main select, main [contenteditable]") || false;
        if (!canRefreshAgentPortfolio({
          syncState: syncStateRef.current,
          pendingSaveCount: pendingSaveRef.current.size,
          observed: observedProjectsRef.current,
          current: projectsRef.current,
          editing: stillEditing,
        }) || !hasNewAgentCloudData(before, cloud)) return;
        // Tell autosave that this is server state, not an Agent edit.
        observedProjectsRef.current = cloud;
        projectsRef.current = cloud;
        setRuntimeProjectSnapshot(cloud, { agent: true });
        setProjects(cloud);
        setActiveId((previous) => cloud.some((item) => item.id === previous) ? previous : cloud[0]?.id || "");
      } catch (error) {
        // Passive refresh failure must never turn a successfully saved edit
        // into a false "unsaved" warning. Retry on focus/online/next interval.
        console.warn("Agent cloud refresh unavailable", error);
      } finally {
        inFlight = false;
      }
    };
    const onVisible = () => { if (!document.hidden) refresh(); };
    const interval = window.setInterval(refresh, 45000);
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [isAgent, cloudReady, roleVerified, userId]);
  useEffect(() => {
    if (!cloudReady || !roleVerified) return;
    const params = new URLSearchParams(window.location.search);
    const opportunityId = params.get("opportunity_id");
    const businessCaseId = params.get("business_case_id");
    if (!opportunityId && !businessCaseId) return;
    const match = findLinkedProject(projectsRef.current, businessCaseId, opportunityId);
    if (match) {
      setActiveId(match.id);
      if (params.get("view")) setStoredView(params.get("view"), stableProjectId(match));
      const preferred = preferredProject(projectsRef.current, match);
      if (preferred.id !== match.id) {
        setActiveId(preferred.id);
        if (params.get("view")) setStoredView(params.get("view"), stableProjectId(preferred));
        writeProjectRoute(window, preferred, params.get("view") || "customer", true);
        if (!isAgent) rememberProject(localStorage, userId, preferred);
      }
      return;
    }
    setActiveId("");
    const revision = requests.next();
    let active = true;
    if (isStableBusinessCaseLink(params) && session) {
      loadBusinessCase(businessCaseId).then((loaded) => {
        if (!active || !requests.accepts(revision)) return;
        if (!loaded) { setSyncError("Business Case not found or access unavailable. Select a project."); return; }
        const migrated = migrateProject(loaded);
        const candidates = projectsRef.current.some((item) => item.id === migrated.id)
          ? projectsRef.current
          : [...projectsRef.current, migrated];
        const preferred = preferredProject(candidates, migrated);
        setProjects((current) => current.some((item) => item.id === migrated.id) ? current : [...current, migrated]);
        setActiveId(preferred.id);
        if (params.get("view")) setStoredView(params.get("view"), stableProjectId(preferred));
        if (preferred.id !== migrated.id) {
          writeProjectRoute(window, preferred, params.get("view") || "customer", true);
          if (!isAgent) rememberProject(localStorage, userId, preferred);
        }
      }).catch((error) => { if (active && requests.accepts(revision)) { setSyncError(error.message); setSyncState("error"); } });
    } else if (supabaseConfigured) {
      setSyncError("Business Case not found. Reopen the Opportunity in CRM or select a project.");
      setSyncState("error");
    } else {
      const imported = opportunityFromSearchParams(params);
      if (imported) {
        const merged = mergeOpportunity(projectsRef.current, imported);
        setProjects(merged.projects);
        activateProject(merged.project, "customer", true);
      }
    }
    return () => { active = false; };
  }, [cloudReady, userId, route, roleVerified]);
  useEffect(() => {
    const applySolarLocation = ({ detail }) => {
      if (!detail?.projectId || !detail.location || detail.userId !== userId) return;
      setProjects((all) => all.map((item) => item.id !== detail.projectId || item.updatedAt !== detail.updatedAt ? item : {
        ...item, assumptions: { ...item.assumptions, hybridSolarLocation: detail.location, hybridSolarYieldKwhPerKwp: detail.location.annualYieldKwhPerKwp },
        updatedAt: new Date().toISOString(),
      }));
    };
    window.addEventListener(SOLAR_LOCATION_EVENT, applySolarLocation);
    return () => window.removeEventListener(SOLAR_LOCATION_EVENT, applySolarLocation);
  }, [userId]);
  const update = (path, value, expectedProjectId = null) => setProjects((all) => {
    if (isReadOnlyAgentProject) return all;
    // Resolve the active project inside the functional state update. This
    // avoids dropping rapid Solution/Adaptive Dimming edits when React batches events
    // before the outer `project` reference has re-rendered.
    const currentProject = all.find((item) => item.id === activeId);
    if (!currentProject || !cloudReady || (expectedProjectId && currentProject.id !== expectedProjectId)) return all;
    if (isArchivedProject(currentProject)) return all;
    const currentReadOnly = isAgent && currentProject.crm?.agentAccessMode === "read_only";
    if (currentReadOnly) return all;
    if (isAgent && path[0] === "pricing") return all;
    if (isAgent && path[0] === "assumptions" && !["energyPrice", "operatingHours", "dealType", "financingPeriod", "serviceAgreementPeriod", "powerAidServicePeriod", "hybridSolarLocation", "hybridSolarYieldKwhPerKwp"].includes(path[1])) return all;
    if (isAgent && path[0] === "additionalCosts") {
      if (path.length !== 1 || !Array.isArray(value)) return all;
      // Keep the agent sanitizer contract while sourcing the project from the
      // current state snapshot instead of the possibly stale render closure.
      const project = currentProject;
      value = sanitizeAgentAdditionalCosts(project.additionalCosts, value);
    }
    const changedAt = new Date().toISOString();
    if (path[0] === "importSheet") {
      const payload = value || {};
      const isOfficial = /^ProjectInputSheet(?:_ITA)?$/i.test(String(payload.sheetName || "").trim());
      const customerName = isOfficial ? String(payload.customerName || "").trim() : "";
      const projectName = isOfficial ? String(payload.projectName || "").trim() : "";
      const importedGroups = Array.isArray(payload.groups) ? payload.groups : [];
      return all.map((item) => {
        if (item.id !== currentProject.id) return item;
        const nextGroups = payload.mode === "append" ? [...(item.groups || []), ...importedGroups] : importedGroups;
        let next = { ...item, groups: nextGroups, updatedAt: changedAt, importedTechnical: { ...(item.importedTechnical || {}), fileName: String(payload.fileName || ""), sheetName: String(payload.sheetName || ""), importedAt: changedAt } };
        if (customerName) next.customer = { ...(item.customer || {}), name: customerName };
        if (projectName) { next.project = { ...(item.project || {}), name: projectName }; next.name = projectName; }
        if (isOfficial && customerName && projectName) next.identitySync = { source: "official_input_sheet", importedAt: changedAt, fileName: String(payload.fileName || ""), sheetName: String(payload.sheetName || ""), customerName, projectName };
        return migrateProject(next);
      });
    }
    const normalized = numeric.has(path.at(-1)) ? numberValue(value) : value;
    if (path[0] === "catalogue") {
      const catalogue = setPath(currentProject, path, normalized).catalogue;
      return all.map((p) => migrateProject({ ...p, catalogue, updatedAt: changedAt }));
    }
    return all.map((p) => {
      if (p.id !== currentProject.id) return p;
      const periodKey = path[0] === "assumptions" && ["serviceAgreementPeriod", "financingPeriod", "powerAidServicePeriod"].includes(path[1]) ? path[1] : null;
      let next = periodKey
        ? updateProjectPeriod(p, periodKey, normalized, changedAt)
        : setPath({ ...p, updatedAt: changedAt }, path, normalized);
      if (isAgent && path.length === 2 && path[0] === "customer" && path[1] === "customerType") {
        next = projectWithCustomerVatType(next, normalized);
      }
      if (path[0] === "solution" && path[1] === "cmsPartner") next = { ...next, solution: changeCmsPartner(next, normalized) };
      if (path[0] === "solution" && path[1] === "adaptiveDimmingPartner") next = { ...next, solution: changeAdaptiveDimmingPartner(next, normalized) };
      if (path[0] === "crm" && path[1] === "status" && normalized === "won") next = setPath(next, ["crm", "closingProbability"], 100);
      if (path[0] === "assumptions" && path[1] === "rateProfileId") {
        const profile = RATE_PROFILES.find((item) => item.id === normalized);
        if (profile?.annualRate != null) next = setPath(next, ["assumptions", "interestRate"], profile.annualRate);
        next = setPath(next, ["assumptions", "interestRateSnapshot"], { profileId: normalized, annualRate: profile?.annualRate ?? numberValue(next.assumptions.interestRate), capturedAt: changedAt });
      }
      if (path[0] === "assumptions" && path[1] === "interestRate") next = setPath(next, ["assumptions", "interestRateSnapshot"], { profileId: "custom", annualRate: normalized, capturedAt: changedAt });
      return markManualIdentityEdit(p, next, path, changedAt);
    });
  });
  const money = (v) => formatMoney(v, project.language, project.project.currency);
  const num = (v, d = 0) => formatNumber(v, project.language, d);
  const create = () => { const p = defaultProject(); p.language = project.language; setProjects((x) => [...x, p]); activateProject(p); };
  const createManualOpportunity = () => { const p = defaultProject(); p.language = project.language; p.crm.opportunityId = p.id; p.crm.uniqueProjectId = p.id; setProjects((all) => [...all, p]); activateProject(p); };
  const importOpportunities = (parsed, meta) => {
    let next = projects, selected = project, created = 0, updated = 0, skipped = 0, errors = 0; const affected = [];
    parsed.opportunities.forEach((opportunity) => {
      const validation = validateOpportunity(opportunity);
      if (validation.length) { errors += 1; return; }
      const merged = mergeOpportunity(next, opportunity); next = merged.projects; selected = merged.project; affected.push(selected.id); if (merged.action === "created") created += 1; else updated += 1;
    });
    skipped += Math.max(0, parsed.opportunities.length - created - updated - errors);
    const audit = createImportAudit({ ...meta, sourceFormat: parsed.sourceFormat, templateVersion: parsed.templateVersion, created, updated, skipped, errors });
    if (!affected.length && project?.id) affected.push(project.id);
    next = next.map((item) => affected.includes(item.id) ? { ...item, crm: { ...item.crm, importHistory: [...(item.crm?.importHistory || []), audit] } } : item);
    setProjects(next); activateProject(selected, "crm"); alert(`Import complete\nCreated: ${created}\nUpdated: ${updated}\nSkipped: ${skipped}\nErrors: ${errors}`);
  };
  const rememberBusinessCaseLink = useCallback(({ opportunityId, caseId }) => {
    setProjects((current) => current.map((item) => item.crm?.opportunityId === opportunityId || item.crm?.uniqueProjectId === opportunityId || item.id === opportunityId ? item.crm?.businessCaseRecordId === caseId ? item : { ...item, crm: { ...(item.crm || {}), opportunityId, uniqueProjectId: opportunityId, businessCaseRecordId: caseId } } : item));
  }, []);
  const removeProject = async (id) => {
    const target = projects.find((item) => item.id === id); if (!target) return;
    const label = target.project?.name || target.name || "project";
    const message = `${t("deleteProject")}: "${label}"?`;
    if (!confirm(message)) return;
    if (supabaseConfigured && session && cloudReady) {
      try { setSyncState("saving"); await deleteCloudProject(id); setSyncState("saved"); setSyncError(""); }
      catch (error) { setSyncState("error"); setSyncError(error.message); alert(`${t("deleteError")}: ${error.message}`); return; }
    }
    const remaining = projects.filter((item) => item.id !== id); const next = remaining.length ? remaining : [defaultProject()]; setProjects(next); if (id === activeId) activateProject(next[0], "projects"); else setView("projects");
  };
  const activateImportedProject = (importedProject, nextView = "existing") => {
    setProjects((all) => dedupeProjects([
      importedProject,
      ...all.filter((item) => item.id !== importedProject.id),
    ], { dedupeImportIdentity: true }));
    activateProject(importedProject, nextView);
  };
  const importProjectFile = async (file) => {
    if (!file) return;
    try {
      const sheets = await readLightingWorkbook(file); const type = detectWorkbookType(sheets); const p = defaultProject(); p.language = project.language;
      if (type === "noleggio") {
        const imported = parseNoleggioWorkbook(sheets); const warning = imported.warnings.length ? `\n\nWarnings:\n- ${imported.warnings.join("\n- ")}` : "";
        const preview = `${imported.projectName}\nOfficial CAPEX: € ${imported.capex.toLocaleString(undefined, { maximumFractionDigits: 2 })}\nAll-inclusive/year: € ${imported.allInclusiveAnnualPayment.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}\nPayment period: ${imported.financingYears} years\nInterest: ${imported.interestRate}%\nTotal project payments: € ${imported.totalCustomerPayments.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${warning}\n\nImport as a new Noleggio Operativo project?`;
        if (!confirm(preview)) return;
        p.customer.name = imported.customerName; p.project.name = imported.projectName; p.name = imported.projectName; if (imported.quotationId) p.project.businessCaseId = imported.quotationId;
        p.groups = [{ ...p.groups[0], name: "Imported luminaires", quantity: imported.lamps }];
        p.assumptions = { ...p.assumptions, dealType: "noleggio_operativo", financingModel: "laas", contractYears: imported.contractYears, financingYears: imported.financingYears, interestRate: imported.interestRate, rateProfileId: "custom", interestRateSnapshot: { profileId: "custom", annualRate: imported.interestRate, capturedAt: new Date().toISOString() }, allInclusiveAnnualPayment: imported.allInclusiveAnnualPayment, officialOfferCapex: imported.capex, officialAnnualOpex: imported.annualOpex };
        p.crm = { ...p.crm, status: "proposal", closingProbability: 25, totalContractValue: null }; p.importedCommercial = { ...imported, fileName: file.name, importedAt: new Date().toISOString() }; p.updatedAt = new Date().toISOString(); activateImportedProject(migrateProject(p, { reconcileIdentity: true }), "assumptions"); return;
      }
      if (type === "planner") {
        const imported = parsePlannerWorkbook(sheets, p.catalogue.led, file.name); const mix = imported.productMix.map((item) => `${item.code}: ${item.quantity}`).join("\n"); const warning = imported.warnings.length ? `\n\nWarnings:\n- ${imported.warnings.join("\n- ")}` : "";
        if (!confirm(`${imported.projectName}\nPlanner technical project\nLuminaires: ${imported.totalQuantity}\n\nProduct mix:\n${mix}${warning}\n\nImport and continue with pricing?`)) return;
        p.customer.name = imported.customerName; p.project.name = imported.projectName; p.name = imported.projectName; p.groups = imported.groups; p.crm = { ...p.crm, status: "lead", closingProbability: 25, totalContractValue: null }; p.importedTechnical = { ...imported, fileName: file.name, importedAt: new Date().toISOString() }; p.updatedAt = new Date().toISOString(); activateImportedProject(migrateProject(p, { reconcileIdentity: true }), "existing"); return;
      }
      const sheet = sheets[0]; const mapping = guessLightingMapping(sheet.headers);
      if (mapping.wattage === "") throw new Error("Could not identify a wattage column. Use the import mapping under Existing Lighting.");
      const imported = buildImportedGroups(sheet.rows, mapping, p.catalogue.led, p.language);
      if (!imported.groups.length) throw new Error("No valid luminaires were found.");
      if (!confirm(`${file.name}\nGeneric lighting file\n${imported.message}\n\nImport as a new project?`)) return;
      const importedProjectName = String(sheet.projectIdCellC6 || "").trim() || file.name.replace(/\.(xlsx?|csv)$/i, "");
      p.project.name = importedProjectName; p.name = importedProjectName; p.groups = imported.groups; p.importedTechnical = { type: "lighting", source: sheet.name, fileName: file.name, totalQuantity: imported.totalQuantity, importedAt: new Date().toISOString() }; activateImportedProject(migrateProject(p, { reconcileIdentity: true }), "existing");
    } catch (error) { alert(`Import failed: ${error.message}`); }
  };
  const reset = () => { if (confirm(t("resetConfirm"))) { const p = defaultProject(); localStorage.removeItem("vimalux-intelligence-projects"); setProjects([p]); activateProject(p); } };
  if (!authReady) return <div className="auth-screen"><div className="auth-card"><strong>VIMALUX Intelligence</strong><p>Connessione a Supabase…</p></div></div>;
  if (supabaseConfigured && !stagingPreview && !session) return <AuthScreen />;
  if (supabaseConfigured && !stagingPreview && (!cloudReady || !roleVerified)) return <div className="auth-screen"><div className="auth-card"><strong>VIMALUX Intelligence</strong><p>{syncError || "Caricamento progetti…"}</p></div></div>;
  return <div className="app" data-active-project-id={selectedProject?.id || ""}><aside data-navigation-managed="react"><div className="brand"><span>V</span><div><strong>VIMALUX</strong><small>Intelligence v1.0</small></div></div><nav>{visibleWorkflow.map(([id, key], i) => <button data-intelligence-view={id} className={view === id ? "active" : ""} onClick={() => setView(id)} key={id}><b>{i + 1}</b>{t(key)}</button>)}{(project.catalogue?.led || []).some((item) => item?.hybrid && item?.active !== false) && <button data-intelligence-view="hybridComparison" className={view === "hybridComparison" ? "active" : ""} onClick={() => setView("hybridComparison")}><b>{visibleWorkflow.length + 1}</b>{hybridComparisonTitle(project.language)}</button>}</nav>
{!isAgent && <hr />}

{!isAgent && <button className={view === "crm" ? "active" : ""} onClick={() => setView("crm")}>{t("crm")}</button>}
{!isAgent && <button className={view === "datek" ? "active" : ""} onClick={() => setView("datek")}>{t("partners")}</button>}
{!isAgent && <button className={view === "partnerReports" ? "active" : ""} onClick={() => setView("partnerReports")}>{t("partnerReports")}</button>}
<button className={view === "projects" ? "active" : ""} onClick={() => setView("projects")}>{t("projects")}</button>{!isAgent && <button className={view === "catalogue" ? "active" : ""} onClick={() => setView("catalogue")}>{t("catalogue")}</button>}{!isAgent && <button data-intelligence-view="orderList" className={view === "orderList" ? "active" : ""} onClick={() => setView("orderList")}>{t("orderList")}</button>}{!isAgent && <button className={view === "admin" ? "active" : ""} onClick={() => setView("admin")}>{t("priceAdmin")}</button>}{!isAgent && <button className={view === "internalReport" ? "active" : ""} onClick={() => setView("internalReport")}>{t("internalReport")}</button>}{supabaseConfigured && !stagingPreview &&
<button className="signout" onClick={() => supabase.auth.signOut()}>{t("signout")}</button>}</aside><main><header><div><small>{selectedProject ? `${project.project.name || project.customer.name} · ${project.project.businessCaseId}` : "Business Case"}</small><h1>{view === "datek" ? t("partners") : t(view === "admin" ? "priceAdmin" : view === "hybridComparison" ? hybridComparisonTitle(project.language) : visibleWorkflow.find((x) => x[0] === view)?.[1] || view)}</h1></div>
<div className="header-actions"><span className={`saved ${syncState}`}>● {syncState === "saving" ? t("saving") : syncState === "error" ? t("syncError") : syncState === "local" ? t("save") : t("synced")}</span>
<select id="vimalux-language" value={project.language} onChange={(e) => update(["language"], e.target.value)} aria-label={t("languageLabel")}><option value="it">Italiano</option><option value="en">English</option><option value="da">Dansk</option><option value="es">Español</option></select>
</div>
</header>{syncError && <div className="sync-error">{syncError}{isAgent && <button type="button" onClick={() => setSyncRetry((version) => version + 1)}>{t("retrySave")}</button>}{isAgent && <small>{t("saveHint")}</small>}</div>}{selectedProject && isArchivedProject(selectedProject) && <div className="sync-error">{t("archivedReadOnly")}</div>}{cloudReady && projects.length === 0 && view !== "projects" && <div className="card"><h2>{t("noAssignedCase")}</h2><p className="muted">{t("openAssignedCase")}</p></div>}{!selectedProject && view !== "projects" && <div className="card"><p>{syncError || t("selectBusinessCase")}</p><button onClick={() => setView("projects")}>{t("projects")}</button></div>}{(Boolean(selectedProject) || view === "projects") && <>{view === "customer" && <Customer p={project} update={update} />}{view === "customer" && !stagingPreview && project.crm?.opportunityId && <ProjectComments key={project.id} client={supabase} projectId={project.crm.opportunityId} userId={session?.user?.id} language={project.language} readOnly={isReadOnlyAgentProject || isArchivedProject(project)} />}{view === "existing" && <Existing p={project} update={update} t={t} readOnly={isReadOnlyAgentProject} />}{view === "solution" && <><Solution p={project} r={result} update={update} t={t} money={money} num={num} /><HybridSummary key={project.id} p={project} update={(path, value) => update(path, value, project.id)} readOnly={isReadOnlyAgentProject || isArchivedProject(project)} knownSolarLocations={projects.map((item) => item?.assumptions?.hybridSolarLocation).filter(Boolean)} /></>}{view === "additionalCosts" && <AdditionalCostsCard p={project} update={update} mode={isAgent ? "agent" : "admin"} />}{!isAgent && view === "pricing" && <Pricing p={project} r={result} update={update} t={t} money={money} />}{view === "assumptions" && (isAgent ? <><AgentAssumptions p={project} update={update} /><ExistingDimmingCard p={project} r={result} update={update} /><ScenarioOptimizerPanel key={project.id} project={project} isAgent={true} /></> : <Assumptions p={project} r={result} update={update} />)}{view === "business" && <Business p={project} r={result} t={t} money={money} num={num} isAgent={isAgent} />}
{view === "hybridComparison" && <><HybridSummary key={`${project.id}:comparison`} p={project} update={(path, value) => update(path, value, project.id)} readOnly={isReadOnlyAgentProject || isArchivedProject(project)} knownSolarLocations={projects.map((item) => item?.assumptions?.hybridSolarLocation).filter(Boolean)} locationOnly allowComparisonSolar /><HybridComparisonPanel p={project} update={(path, value) => update(path, value, project.id)} readOnly={isReadOnlyAgentProject || isArchivedProject(project)} /></>}
{view === "report" && <><CommercialApprovalPanel project={project} result={approvalResult} isAgent={isAgent} canApprove={!isAgent} syncState={syncState} /><Report p={project} r={result} t={t} money={money} num={num} /></>}
{!isAgent && view === "internalReport" && <><CommercialApprovalPanel project={project} result={approvalResult} canApprove syncState={syncState} /><InternalReport p={project} r={result} update={update} money={money} /></>}
{!isAgent && view === "crm" && <CrmOpportunity projects={activeSyncedProjects} active={syncedProject} update={update} money={money} onImport={importOpportunities} onManual={createManualOpportunity} setView={setView} currentUser={session?.user?.email || "Local user"} getLinkedBusinessCaseId={getLinkedBusinessCaseId} createOrOpenBusinessCase={createOrOpenBusinessCase} onBusinessCaseLinked={rememberBusinessCaseLink} />}{!isAgent && view === "datek" && <CmsPartnerDashboard projects={activeSyncedProjects} money={money} />}{!isAgent && view === "partnerReports" && <><InvestorReportPanel project={project} result={calculatedResult} /><PartnerReports projects={activeSyncedProjects} p={syncedProject} money={money} /></>}{view === "projects" && <Projects list={projects} activeId={activeId} select={(id) => activateProject(projects.find((item) => item.id === id))} remove={isAgent ? undefined : removeProject} create={isAgent ? undefined : create} importProjectFile={importProjectFile} t={t} />}{!isAgent && view === "catalogue" && <CatalogueExtended p={project} update={update} projects={projects} />}{!isAgent && view === "orderList" && <ProcurementPanel key={project.id} p={project} />}{!isAgent && view === "admin" && <Admin p={project} r={result} setView={setView} reset={reset} t={t} />}</>}</main></div>;
}

function hybridComparisonTitle(language) {
  return ({ it: "Confronto Smart LED / Hybrid", en: "Smart LED / Hybrid comparison", da: "Sammenlign LED / Hybrid", es: "Comparación LED / Híbrido" })[language] || "Confronto Smart LED / Hybrid";
}
function AuthScreen() { const [email, setEmail] = useState(""); const [password, setPassword] = useState(""); const [message, setMessage] = useState(""); const [busy, setBusy] = useState(false); const submit = async (event) => { event.preventDefault(); setBusy(true); setMessage(""); const { error } = await supabase.auth.signInWithPassword({ email, password }); if (error) setMessage(error.message); setBusy(false); }; return <div className="auth-screen"><form className="auth-card" onSubmit={submit}><div className="auth-logo">V</div><h1>VIMALUX Intelligence</h1><p>Accedi con l’account Supabase autorizzato.<br />Sign in with your authorised Supabase account.</p><Field label="Email" type="email" value={email} onChange={setEmail} /><Field label="Password" type="password" value={password} onChange={setPassword} />{message && <div className="sync-error">{message}</div>}<button className="primary" disabled={busy}>{busy ? "Accesso…" : "Accedi / Sign in"}</button></form></div>; }
function setPath(object, path, value) { const copy = structuredClone(object); let cursor = copy; path.slice(0, -1).forEach((k) => (cursor = cursor[k])); cursor[path.at(-1)] = value; return migrateProject(copy); }
function activeUiLanguage() { return document.querySelector("#vimalux-language")?.value || "it"; }
function inputLocale(language) { return language === "da" ? "da-DK" : language === "es" ? "es-BO" : language === "en" ? "en-IE" : "it-IT"; }
function cleanInputNumber(value) { const n = Number(value); return Number.isFinite(n) ? Number(n.toFixed(6)) : 0; }
function formatInputNumber(value, language = activeUiLanguage()) { const n = Number(value); if (!Number.isFinite(n)) return ""; return new Intl.NumberFormat(inputLocale(language), { useGrouping: true, minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(n); }
function NumericInput({ value, onChange, placeholder, disabled = false }) { const [draft, setDraft] = useState(value == null ? "" : String(cleanInputNumber(value))); const [focused, setFocused] = useState(false); useEffect(() => { if (!focused) setDraft(value == null ? "" : String(cleanInputNumber(value))); }, [value, focused]); const display = focused ? draft : (value == null || value === "" ? "" : formatInputNumber(value)); return <input inputMode="decimal" value={display} placeholder={placeholder} disabled={disabled} onFocus={() => { setDraft(value == null ? "" : String(cleanInputNumber(value))); setFocused(true); }} onChange={(e) => setDraft(e.target.value)} onBlur={() => { onChange(draft); setFocused(false); }} />; }
const Field = ({ label, value, onChange, type = "text", children, disabled = false }) => <label className={disabled ? "field-disabled" : ""}><span>{label}</span>{children ? <select aria-label={label} disabled={disabled} value={value} onChange={(e) => onChange(e.target.value)}>{children}</select> : typeof value === "number" ? <NumericInput disabled={disabled} value={value} onChange={onChange} /> : <input type={type} disabled={disabled} value={value ?? ""} onChange={(e) => onChange(e.target.value)} />}</label>;
const Toggle = ({ label, value, onChange, disabled = false, title = "" }) => <label className={`toggle ${disabled ? "field-disabled" : ""}`} title={title}><input type="checkbox" checked={Boolean(value)} disabled={disabled} onChange={(e) => onChange(e.target.checked)} /><span>{label}</span></label>;
const Card = ({ title, children, className = "" }) => <section className={`card ${className}`.trim()}><h2>{title}</h2>{children}</section>;

function AgentAssumptions({ p, update }) {
  const it = p.language === "it";
  const type = p.assumptions.dealType || "cash";
  const adaptive = Boolean(p.solution?.powerAidEnabled);
  return <Card title={it ? "Assunzioni progetto" : "Project assumptions"}>
    <div className="form-grid">
      <AgentCustomerType project={p} update={update} disabled={p.crm?.agentAccessMode === "read_only"} />
      <Field label={it ? "Prezzo energia (EUR/kWh)" : "Energy price (EUR/kWh)"} value={p.assumptions.energyPrice} onChange={(v) => update(["assumptions","energyPrice"],v)} />
      <Field label={it ? "Ore operative annue" : "Annual operating hours"} value={p.assumptions.operatingHours} onChange={(v) => update(["assumptions","operatingHours"],v)} />
      <Field label={it ? "Soluzione commerciale" : "Commercial solution"} value={type} onChange={(v) => update(["assumptions","dealType"],v)}>
        <option value="cash">{it ? "Acquisto diretto" : "Direct purchase"}</option>
        <option value="finance">{it ? "Finanziamento ESCO" : "ESCO financing"}</option>
        <option value="noleggio_operativo">Noleggio Operativo / LaaS</option>
      </Field>
      {type === "finance" && <Field label={it ? "Durata finanziamento (anni)" : "Financing period (years)"} value={p.assumptions.financingPeriod} onChange={(v) => update(["assumptions","financingPeriod"],v)} />}
      <Field label={it ? "Durata servizi CMS / contratto (anni)" : "CMS / contract service period (years)"} value={p.assumptions.serviceAgreementPeriod} onChange={(v) => update(["assumptions","serviceAgreementPeriod"],v)} />
      {adaptive && <Field label={it ? "Durata Adaptive Dimming (anni)" : "Adaptive Dimming period (years)"} value={p.assumptions.powerAidServicePeriod} onChange={(v) => update(["assumptions","powerAidServicePeriod"],v)} />}
      <Field label={it ? "Periodo di analisi (automatico)" : "Analysis period (automatic)"} value={p.assumptions.serviceAgreementPeriod} disabled onChange={() => {}} />
    </div>
    <p className="muted">{it
      ? "L’agente può modificare le durate specifiche del progetto. La durata Adaptive Dimming non può superare la durata servizi CMS/contratto e il periodo di analisi segue automaticamente la durata servizi."
      : "The agent can change project-specific durations. Adaptive Dimming cannot exceed the CMS/contract service period and the analysis period follows the service period automatically."}</p>
  </Card>;
}
function Customer({ p, update }) { const t = useT(p.language); const c = [["name", "customerName"],["province", "province"],["region", "region"],["country", "country"],["contact", "contactPerson"],["title", "contactTitle"],["email", "Email"],["telephone", "telephone"]]; const q = [["name", "projectName"],["businessCaseId", "Business Case ID"],["consultant", "salesConsultant"],["date", "projectDate"],["currency", "currency"]]; return <div className="two-col"><Card title={t("customerLabel")}><div className="form-grid">{c.map(([k,l]) => <Field key={k} label={t(l)} value={p.customer[k]} onChange={(v) => update(["customer", k], v)} />)}</div></Card><Card title={t("projectLabel")}><div className="form-grid">{q.map(([k,l]) => <Field key={k} label={t(l)} type={k === "date" ? "date" : "text"} value={p.project[k]} onChange={(v) => update(["project", k], v)} />)}</div></Card></div>; }

function Existing({ p, update, t, readOnly = false }) {
  const [importer, setImporter] = useState(null); const [importError, setImportError] = useState(""); const [filterTechnology, setFilterTechnology] = useState("ALL"); const [filterWattage, setFilterWattage] = useState("ALL"); const [bulkProduct, setBulkProduct] = useState("");
  const categoryLabel = (value) => ({ STREET: p.language === "it" ? "Stradale" : "Street", URBAN: p.language === "it" ? "Urbano" : "Urban", GLOBO: "Globo", FLOODLIGHT: p.language === "it" ? "Proiettore" : "Floodlight", UPLIGHT: "Uplight", LANTERN: p.language === "it" ? "Lanterna" : "Lantern", RETROFIT_KIT: "Retrofit kit", OTHER: p.language === "it" ? "Altro" : "Other" }[String(value || "OTHER").toUpperCase()] || value || "—");
  const add = () => update(["groups"], [...p.groups, { id: uid(), name: `${p.language === "it" ? "Gruppo" : "Group"} ${p.groups.length + 1}`, quantity: 0, technology: "SAP", luminaireCategory: "OTHER", existingCategory: "OTHER", existingWattage: 0, upgradeSelected: true, proposedProductId: p.catalogue.led[0]?.id || "", projectLedWattage: p.catalogue.led[0]?.wattage || null, smartAssigned: true, powerAidAssigned: true }]);
  const remove = (id) => update(["groups"], p.groups.filter((g) => g.id !== id));
  const matchesFilter = (g) => (filterTechnology === "ALL" || g.technology === filterTechnology) && (filterWattage === "ALL" || String(g.existingWattage) === filterWattage);
  const visibleGroups = p.groups.map((g,i) => ({g,i})).filter(({g}) => matchesFilter(g));
  const wattages = [...new Set(p.groups.filter((g) => filterTechnology === "ALL" || g.technology === filterTechnology).map((g) => String(g.existingWattage)))].sort((a,b) => Number(a)-Number(b));
  const applyProduct = () => { if (!bulkProduct || !visibleGroups.length) return; const selected = p.catalogue.led.find((product) => product.id === bulkProduct); update(["groups"], p.groups.map((group) => matchesFilter(group) ? changeGroupLuminaire(group, selected) : group)); };
  const setUpgradeForVisible = (upgradeSelected) => { if (!visibleGroups.length) return; update(["groups"], p.groups.map((group) => matchesFilter(group) ? { ...group, upgradeSelected } : group)); };
  const productsForGroup = (group) => { const category = group.luminaireCategory || group.existingCategory || "OTHER"; const active = p.catalogue.led.filter((product) => product.active); const compatible = active.filter((product) => { const categories = Array.isArray(product.compatibleExistingCategories) ? product.compatibleExistingCategories : []; return !categories.length || categories.includes(category); }); const candidates = compatible.length ? compatible : active; const current = p.catalogue.led.find((product) => product.id === group.proposedProductId); return current && !candidates.some((product) => product.id === current.id) ? [current, ...candidates] : candidates; };
  const categoryOptions = p.language === "it" ? [["STREET","Stradale"],["URBAN","Arredo urbano"],["GLOBO","Globo"],["FLOODLIGHT","Proiettore"],["UPLIGHT","Incasso / uplight"],["LANTERN","Lanterna"],["OTHER","Altro"]] : [["STREET","Street"],["URBAN","Urban / decorative"],["GLOBO","Globe"],["FLOODLIGHT","Floodlight"],["UPLIGHT","In-ground / uplight"],["LANTERN","Lantern"],["OTHER","Other"]];
  const openFile = async (file) => { if (!file) return; setImportError(""); try { const sheets = await readLightingWorkbook(file); const first = sheets.findIndex((sheet) => sheet.headers.length); if (first < 0) throw new Error(p.language === "it" ? "Il file non contiene dati." : "The file contains no data."); setImporter({ fileName: file.name, sheets, sheetIndex: first, mode: "individual", mapping: guessLightingMapping(sheets[first].headers) }); } catch (error) { setImportError(error.message); } };
  return <><Card title={t("existing")}><div className="import-actions"><label className="file-button"><input type="file" accept=".xlsx,.csv" onChange={(e) => openFile(e.target.files?.[0])} />{p.language === "it" ? "Importa Excel / CSV" : "Import Excel / CSV"}</label><span>{p.language === "it" ? "Mappa le colonne di tipo lampada, potenza e quantità." : "Map lamp type, wattage and quantity columns."}</span></div>{importError && <div className="sync-error">{importError}</div>}<div className="bulk-panel"><h3>{p.language === "it" ? "Assegnazione massiva prodotto LED" : "Bulk LED product assignment"}</h3><div className="bulk-controls"><Field label={p.language === "it" ? "Filtra tecnologia" : "Filter technology"} value={filterTechnology} onChange={(value) => { setFilterTechnology(value); setFilterWattage("ALL"); }}><option value="ALL">{p.language === "it" ? "Tutte" : "All"}</option>{[["SAP","SAP / HPS"],["MH","MH"],["MERCURY","Mercury / HQL"],["LED","Existing LED"],["OTHER","Other"]].map(([value,label]) => <option key={value} value={value}>{label}</option>)}</Field><Field label={p.language === "it" ? "Filtra potenza" : "Filter wattage"} value={filterWattage} onChange={setFilterWattage}><option value="ALL">{p.language === "it" ? "Tutte" : "All"}</option>{wattages.map((value) => <option key={value} value={value}>{value} W</option>)}</Field><Field label={p.language === "it" ? "Nuovo prodotto LED" : "New LED product"} value={bulkProduct} onChange={setBulkProduct}><option value="">-</option>{p.catalogue.led.filter((product) => product.active).map((product) => <option key={product.id} value={product.id}>{product.brand} {product.name} · {product.wattage} W</option>)}</Field><button className="primary" disabled={!bulkProduct || !visibleGroups.length} onClick={applyProduct}>{p.language === "it" ? "Applica a tutti i risultati" : "Apply to all results"}</button></div><div className="bulk-result"><span>{visibleGroups.length} / {p.groups.length} {p.language === "it" ? "righe visualizzate" : "rows shown"}</span>{(filterTechnology !== "ALL" || filterWattage !== "ALL") && <button onClick={() => { setFilterTechnology("ALL"); setFilterWattage("ALL"); }}>{p.language === "it" ? "Cancella filtri" : "Clear filters"}</button>}<div className="bulk-selection-actions"><button className="primary" onClick={() => setUpgradeForVisible(true)}>{p.language === "it" ? "Seleziona risultati" : "Select results"}</button><button onClick={() => setUpgradeForVisible(false)}>{p.language === "it" ? "Escludi risultati" : "Exclude results"}</button></div></div></div><div className="table-scroll"><table><thead><tr>{[p.language === "it" ? "Gruppo" : "Group",p.language === "it" ? "Quantità" : "Quantity",p.language === "it" ? "Tecnologia" : "Technology",p.language === "it" ? "Tipo apparecchio" : "Luminaire type",p.language === "it" ? "Potenza esistente" : "Existing wattage",p.language === "it" ? "Da sostituire" : "Upgrade",p.language === "it" ? "Prodotto LED" : "Proposed LED",p.language === "it" ? "Potenza impostata" : "Configured wattage",""].map((x) => <th key={x}>{x}</th>)}</tr></thead><tbody>{visibleGroups.map(({g,i}) => <tr key={g.id}><td><input value={g.name} onChange={(e) => update(["groups", i, "name"], e.target.value)} /></td><td><NumericInput value={g.quantity} onChange={(v) => update(["groups", i, "quantity"], v)} /></td><td><select value={g.technology} onChange={(e) => update(["groups", i, "technology"], e.target.value)}>{[["SAP","SAP / HPS"],["MH","MH"],["MERCURY","Mercury / HQL"],["LED","Existing LED"],["OTHER","Other"]].map((x) => <option value={x[0]} key={x[0]}>{x[1]}</option>)}</select></td><td><select value={g.luminaireCategory || g.existingCategory || "OTHER"} disabled={readOnly} onChange={(e) => { const category = e.target.value; update(["groups", i], { ...g, luminaireCategory: category, existingCategory: category }); }}>{categoryOptions.map(([value,label]) => <option value={value} key={value}>{label}</option>)}</select></td><td><NumericInput value={g.existingWattage} onChange={(v) => update(["groups", i, "existingWattage"], v)} /></td><td><input type="checkbox" checked={g.upgradeSelected !== false} onChange={(e) => update(["groups", i, "upgradeSelected"], e.target.checked)} /></td><td><select value={g.proposedProductId} disabled={g.upgradeSelected === false} onChange={(e) => { const productId = e.target.value; const product = p.catalogue.led.find((item) => item.id === productId); update(["groups", i], changeGroupLuminaire(g, product)); }}>{productsForGroup(g).map((x) => <option value={x.id} key={x.id}>{x.brand} {x.name} · {x.wattage} W{x.active ? "" : (p.language === "it" ? " · Legacy / inattivo" : " · Legacy / inactive")}</option>)}</select></td><td><div className="wattage-input"><NumericInput value={g.projectLedWattage ?? p.catalogue.led.find((item) => item.id === g.proposedProductId)?.wattage ?? ""} disabled={g.upgradeSelected === false} onChange={(v) => update(["groups", i, "projectLedWattage"], v)} /><span>W</span></div></td><td><button className="danger" onClick={() => remove(g.id)}>{t("remove")}</button></td></tr>)}</tbody></table></div><button className="primary" onClick={add}>+ {t("add")}</button><p className="hint">SAP / HPS: {p.assumptions.sapFactor}× · MH: {p.assumptions.mhFactor}× · Mercury / HQL: {p.assumptions.mercuryFactor}×</p></Card>{importer && <LightingImportModal p={p} state={importer} setState={setImporter} close={() => setImporter(null)} apply={(groups, mode) => { const sheet = importer.sheets[importer.sheetIndex] || {}; update(["importSheet"], { groups, mode, customerName: sheet.customerName, projectName: sheet.projectName, sheetName: sheet.name, fileName: importer.fileName }); setImporter(null); }} />}</>;
}

function LightingImportModal({ p, state, setState, close, apply }) { const sheet = state.sheets[state.sheetIndex]; const setMapping = (field, value) => setState({ ...state, mapping: { ...state.mapping, [field]: value } }); const preview = state.mapping.wattage === "" ? null : buildImportedGroups(sheet.rows, state.mapping, p.catalogue.led, p.language, state.mode); const labels = p.language === "it" ? { title:"Importa illuminazione esistente",sheet:"Foglio",type:"Tipo lampada",category:"Tipo apparecchio",watt:"Potenza (W)",qty:"Quantità (opzionale)",name:"Via / posizione (opzionale)",asset:"ID lampada / palo (opzionale)",skip:"- Ignora -",replace:"Sostituisci righe",append:"Aggiungi righe",cancel:"Annulla",individual:"Una riga per lampada",grouped:"Raggruppa tipo e potenza" } : { title:"Import existing lighting",sheet:"Sheet",type:"Lamp type",category:"Luminaire category",watt:"Wattage (W)",qty:"Quantity (optional)",name:"Street / location (optional)",asset:"Luminaire / pole ID (optional)",skip:"- Skip -",replace:"Replace rows",append:"Append rows",cancel:"Cancel",individual:"One row per luminaire",grouped:"Group by type and wattage" }; const mappingField = (field,label,required=false) => <label><span>{label}{required ? " *" : ""}</span><select value={state.mapping[field]} onChange={(e) => setMapping(field, e.target.value)}><option value="">{labels.skip}</option>{sheet.headers.map((header,index) => <option key={`${header}-${index}`} value={index}>{header}</option>)}</select></label>; return <div className="modal-backdrop" role="dialog" aria-modal="true"><section className="import-modal"><div className="modal-head"><div><h2>{labels.title}</h2><p>{state.fileName} · {sheet.rows.length} {p.language === "it" ? "righe" : "rows"} · {sheet.headers.length} {p.language === "it" ? "colonne" : "columns"}</p></div><button onClick={close} aria-label="Close">×</button></div>{state.sheets.length > 1 && <Field label={labels.sheet} value={state.sheetIndex} onChange={(value) => { const index = Number(value); setState({ ...state, sheetIndex: index, mapping: guessLightingMapping(state.sheets[index].headers) }); }}>{state.sheets.map((item,index) => <option key={item.name} value={index}>{item.name}</option>)}</Field>}<div className="import-mode"><label><input type="radio" checked={state.mode === "individual"} onChange={() => setState({ ...state, mode: "individual" })} /><span>{labels.individual}</span></label><label><input type="radio" checked={state.mode === "grouped"} onChange={() => setState({ ...state, mode: "grouped" })} /><span>{labels.grouped}</span></label></div><div className="mapping-grid">{mappingField("assetId",labels.asset)}{mappingField("name",labels.name)}{mappingField("technology",labels.type)}{mappingField("category",labels.category)}{mappingField("wattage",labels.watt,true)}{mappingField("quantity",labels.qty)}</div><div className="import-preview"><strong>{preview ? preview.message : p.language === "it" ? "Seleziona la colonna potenza." : "Select the wattage column."}</strong>{preview && <span>{preview.skipped} {p.language === "it" ? "righe ignorate" : "rows skipped"}</span>}</div><div className="preview-table"><table><thead><tr><th>{state.mode === "individual" ? p.language === "it" ? "Lampada" : "Luminaire" : p.language === "it" ? "Gruppo" : "Group"}</th><th>{p.language === "it" ? "Tipo" : "Type"}</th><th>W</th><th>{p.language === "it" ? "Quantità" : "Quantity"}</th></tr></thead><tbody>{preview?.groups.slice(0,8).map((group) => <tr key={group.id}><td>{group.name}</td><td>{group.technology}</td><td>{group.existingWattage}</td><td>{group.quantity}</td></tr>)}</tbody></table>{preview?.groups.length > 8 && <p className="hint">+ {preview.groups.length - 8} {p.language === "it" ? "altre righe" : "more rows"}</p>}</div><div className="modal-actions"><button onClick={close}>{labels.cancel}</button><button className="secondary" disabled={!preview?.groups.length} onClick={() => apply(preview.groups,"append")}>{labels.append}</button><button className="primary" disabled={!preview?.groups.length} onClick={() => { if (confirm(p.language === "it" ? "Sostituire le righe esistenti con i dati importati?" : "Replace existing rows with the imported data?")) apply(preview.groups,"replace"); }}>{labels.replace}</button></div></section></div>; }
function ProductSelect({ label, type, p, value, onChange, cmsPartner = resolveCmsPartner(p) }) { const products = availableCmsProducts(p, cmsPartner, type); return <Field label={label} value={products.some((x) => x.id === value) ? value : ""} onChange={onChange}><option value="">{solutionT(p.language, "selectProduct")}</option>{products.map((x) => <option key={x.id} value={x.id}>{x.brand} {partnerDisplayText(x.name)}</option>)}</Field>; }
function Solution({ p, r, update, t, money, num }) { const s = (key, ...args) => solutionT(p.language, key, ...args); const ledProducts = [...r.groupRows.reduce((products, group) => { const id = group.product?.id; if (!group.upgradeSelected || !id || !group.quantity) return products; const current = products.get(id) || { label: `${group.product.brand || ""} ${group.product.name || ""} · ${num(group.product.wattage || 0)} W`.trim(), quantity: 0, total: 0 }; current.quantity += group.quantity; current.total += group.salesTotal; products.set(id,current); return products; }, new Map()).values()]; const partnerPricingRows = partnerEquipmentPricingRows(p); const partnerCapexRows = partnerPricingRows.filter((row) => row.costType === "capex" && row.total > 0).map((row) => [row.label.replace(/^Partner\s*·\s*/i,""),row.q,row.total]); const partnerAnnualRows = partnerPricingRows.filter((row) => row.costType === "opex_annual" && row.total > 0); const smartRows = [r.lcuQuantity > 0 ? ["LCU",r.lcuQuantity,r.smartHardwareCapex] : null,r.implementationCapex > 0 ? [s("implementation"),r.lcuQuantity,r.implementationCapex] : null,r.cmsEnabled && r.cmsOpex > 0 ? ["CMS",r.lcuQuantity,r.cmsOpex] : null,r.hardware.gatewayQty > 0 ? [s("gateway"),r.hardware.gatewayQty,r.gatewayCapex] : null,r.gatewayOpex > 0 ? [s("gatewayOpex"),r.hardware.gatewayQty,r.gatewayOpex] : null,r.hardware.antennaQty > 0 ? [s("antenna"),r.hardware.antennaQty,r.antennaCapex] : null,r.hardware.meterQty > 0 ? [s("energyMeter"),r.hardware.meterQty,r.meterCapex] : null,...partnerCapexRows].filter(Boolean); const smartCapex = r.smartHardwareCapex + r.implementationCapex + r.gatewayCapex + r.antennaCapex + r.meterCapex + partnerCapexRows.reduce((sum,row) => sum + row[2],0); const setSmartEnabled = (enabled) => { update(["solution","smartEnabled"],enabled); if (!enabled) { update(["solution","cmsEnabled"],false); update(["solution","powerAidEnabled"],false); } }; const setCmsEnabled = (enabled) => { update(["solution","cmsEnabled"],enabled); if (!enabled) update(["solution","powerAidEnabled"],false); }; return <div className="two-col"><Card title={t("solution")}><div className="toggles"><Toggle label={s("smartOnline")} value={p.solution.smartEnabled} onChange={setSmartEnabled} /><Toggle label="CMS" value={p.solution.cmsEnabled} disabled={!p.solution.smartEnabled} title={!p.solution.smartEnabled ? s("cmsRequiresSmart") : ""} onChange={setCmsEnabled} /><Toggle label="Adaptive Dimming" value={p.solution.powerAidEnabled} disabled={!p.solution.smartEnabled || !p.solution.cmsEnabled} title={!p.solution.smartEnabled || !p.solution.cmsEnabled ? s("adaptiveRequiresCms") : ""} onChange={(v) => update(["solution","powerAidEnabled"],v)} /></div><WarrantySelector p={p} update={update} /><p className="hint">{s("lcuIncluded")}</p><div className="form-grid"><Field label={s("cmsPartner")} value={resolveCmsPartner(p)} onChange={(v) => update(["solution","cmsPartner"],v)}><option value="">{s("selectCmsPartner")}</option>{cmsPartnerOptions(p).map((name) => <option key={name} value={name}>{name}</option>)}</Field><ProductSelect label="LCU" type="LCU" p={p} value={p.solution.lcuProductId} onChange={(v) => update(["solution","lcuProductId"],v)} cmsPartner={resolveCmsPartner(p)} /></div><div className="optional-equipment"><Toggle label={s("extraPanelEquipment")} value={Boolean(p.solution.panelEquipmentEnabled)} disabled={!p.solution.smartEnabled} onChange={(v) => update(["solution","panelEquipmentEnabled"],v)} />{p.solution.panelEquipmentEnabled && <><p className="hint">{s("panelEquipmentHint")}</p><div className="form-grid"><ProductSelect label={s("gateway")} type="Gateway" p={p} value={p.solution.gatewayProductId} onChange={(v) => update(["solution","gatewayProductId"],v)} /><Field label={s("panelGatewayQuantity")} value={p.solution.gatewayQuantity} onChange={(v) => update(["solution","gatewayQuantity"],v)} /><ProductSelect label={s("antenna")} type="Antenna" p={p} value={p.solution.antennaProductId} onChange={(v) => update(["solution","antennaProductId"],v)} /><Field label={s("panelAntennaQuantity")} value={p.solution.antennaQuantity} onChange={(v) => update(["solution","antennaQuantity"],v)} /><ProductSelect label={s("meter")} type="Energy Meter" p={p} value={p.solution.meterProductId} onChange={(v) => update(["solution","meterProductId"],v)} /><Field label={s("panelMeterQuantity")} value={p.solution.meterQuantity} onChange={(v) => update(["solution","meterQuantity"],v)} /></div></>}</div>{(Number(p.solution.cmsPortfolioPricingReferenceLuminaires) > 0 || p.solution.freePilotTrafficSensor === true) && <div className="optional-equipment" data-testid="project-specific-pilot-sensor"><strong>{p.language === "it" ? "Condizione speciale: solo questo Business Case" : p.language === "da" ? "Særligt vilkår: kun denne Business Case" : p.language === "es" ? "Condición especial: solo este proyecto" : "Special term: this Business Case only"}</strong><Toggle label={p.language === "it" ? "Fornire gratuitamente il sensore di traffico per il test" : p.language === "da" ? "Gratis trafiksensor kun til denne pilot" : p.language === "es" ? "Sensor de tráfico gratuito solo para este piloto" : "Free traffic sensor hardware for this pilot only"} value={p.solution.freePilotTrafficSensor === true} onChange={(v) => update(["solution","freePilotTrafficSensor"],v)} /><p className="hint">{p.language === "it" ? "Il sensore gratuito comparira nella proposta solo se attivato per questo progetto. Installazione, alimentazione, connettivita e manutenzione non sono automaticamente incluse. Richiede autorizzazione commerciale." : p.language === "da" ? "Gratis sensor vises kun i tilbuddet, når det er aktiveret i denne Business Case. Installation, strøm, forbindelse og vedligeholdelse er ikke automatisk gratis. Kræver kommerciel godkendelse." : p.language === "es" ? "El sensor gratuito se mostrara solo en esta propuesta si esta activado. Instalacion, alimentacion, conectividad y mantenimiento se acuerdan por separado." : "A free sensor appears only in this project's proposal when enabled. Installation, power, connectivity and maintenance are separate; commercial approval required."}</p></div>}<PartnerEquipmentSelector p={p} update={update} /><PartnerEquipmentSelector p={p} update={update} adaptive={false} /></Card><Card title={s("summary")}><div className="solution-quantity-grid"><div><span>{s("existingTotal")}</span><strong>{num(r.totalQuantity)}</strong></div><div><span>{s("selectedForUpgrade")}</span><strong>{num(r.upgradedQuantity)}</strong></div><div><span>{s("notUpgraded")}</span><strong>{num(r.notUpgradedQuantity)}</strong></div></div><p className="hint"><strong>{s("ledLuminaires")}</strong></p><Breakdown rows={ledProducts.map((product) => [product.label,product.quantity,product.total])} money={money} number={num} /><div className="summary-line"><span>{s("ledSubtotal")} · {num(r.upgradedQuantity)} {t("units")}</span><strong>{money(r.ledCapex)}</strong></div>{r.smartEnabled && <><p className="hint"><strong>Smart Lighting</strong></p><div className="lcu-callout"><small>{s("calculatedLcu")}</small><strong>{num(r.lcuQuantity)} {t("units")}</strong><span>{s("lcuPerLuminaire")}</span></div><Breakdown rows={smartRows} money={money} number={num} /><div className="summary-line"><span>{s("smartCapexSubtotal")}</span><strong>{money(smartCapex)}</strong></div></>}{r.freight > 0 && <div className="summary-line"><span>{s("freight")}</span><strong>{money(r.freight)}</strong></div>}<div className="summary-line"><span>{t("capex")}</span><strong>{money(r.totalCapex)}</strong></div><div className="summary-line"><span>{s("fixedAnnualOpex")}</span><strong>{money(r.fixedAnnualOpex)}</strong></div>{partnerAnnualRows.map((row) => <div className="summary-line" key={row.id}><span>{row.label.replace(/^Partner\s*·\s*/i,"")} · {s("annual")}</span><strong>{money(row.total)}</strong></div>)}{r.powerAidEnabled && <><div className="summary-line service-fee-line"><span>{s("adaptiveFee")}</span><strong>{money(r.powerAidCustomerFee)}</strong></div>{r.powerAidCustomerFee <= 0 && <p className="hint">{s("zeroAdaptiveFee")}</p>}</>}</Card></div>; }
const Breakdown = ({ rows, money, number = (value) => value }) => <div className="breakdown">{rows.map(([l,q,total]) => <div key={l}><span>{l}</span><span>{number(q)} × {q ? money(total/q) : money(0)}</span><strong>{money(total)}</strong></div>)}</div>;

function Pricing({ p, r, update, t, money }) {
  const it = p.language === "it";
  const productRow = (id,label,q,product,key,total,costKey=key) => ({id,label,q,productId:product.id,key,cost:product[costKey] || 0,cat:product[key] || 0,total});
  const dynamicPartnerRows = partnerEquipmentPricingRows(p);
  const dynamicPartnerCapexRows = dynamicPartnerRows.filter((row) => row.costType === "capex");
  const dynamicPartnerOpexRows = dynamicPartnerRows.filter((row) => row.costType === "opex_annual");
  const rows = [
    ...r.groupRows.map((g,i) => g.upgradeSelected ? ({id:g.id,label:`LED · ${g.product.name}`,q:g.quantity,cost:g.product.costPrice,cat:g.product.salesPrice,total:g.salesTotal,groupIndex:i}) : null).filter(Boolean),
    productRow("lcu","LCU",r.lcuQuantity,r.hardware.lcu,"salesPrice",r.smartHardwareCapex,"costPrice"),
    productRow("implementation",it ? "Implementazione LCU" : "LCU implementation",r.lcuQuantity,r.hardware.lcu,"implementationSalesPrice",r.implementationCapex,"implementationCost"),
    productRow("gateway","Gateway",r.hardware.gatewayQty,r.hardware.gateway,"salesPrice",r.gatewayCapex,"costPrice"),
    productRow("antenna","Antenna",r.hardware.antennaQty,r.hardware.antenna,"salesPrice",r.antennaCapex,"costPrice"),
    productRow("meter",it ? "Contatore" : "Energy meter",r.hardware.meterQty,r.hardware.meter,"salesPrice",r.meterCapex,"costPrice"),
    ...dynamicPartnerCapexRows,
    {id:"freight",label:it ? "Trasporto" : "Freight",q:r.upgradedQuantity,cost:p.assumptions.freightCostPerLamp,cat:p.assumptions.freightSalesPerLamp,total:r.freight,assumptionKey:"freightSalesPerLamp"},
    productRow("cms",it ? "CMS / anno" : "CMS / year",r.lcuQuantity,r.hardware.lcu,"annualSalesPrice",r.cmsOpex,"annualCost"),
    productRow("gateway-opex",it ? "Gateway OPEX / anno" : "Gateway OPEX / year",r.hardware.gatewayQty,r.hardware.gateway,"annualSalesPrice",r.gatewayOpex,"annualCost"),
    ...dynamicPartnerOpexRows,
    {id:"poweraid",label:it ? "Fee cliente Adaptive Dimming (% risparmio incrementale)" : "Adaptive Dimming customer fee (% incremental saving)",q:1,cost:p.assumptions.powerAidSupplierSharePercent,costTotal:r.powerAidSupplierCost,cat:p.assumptions.powerAidCustomerFeePercent,total:r.powerAidCustomerFee,assumptionKey:"powerAidCustomerFeePercent",percent:true},
  ];
  const setProductOverride = (row,value) => { const overrides = { ...p.pricing.overrides }; const productOverrides = { ...(overrides[row.productId] || {}) }; if (value === "" || value == null) delete productOverrides[row.key]; else productOverrides[row.key] = numberValue(value); if (Object.keys(productOverrides).length) overrides[row.productId] = productOverrides; else delete overrides[row.productId]; update(["pricing","overrides"],overrides); };
  const priceIssues = unverifiedProductPrices(p);
  return <Card title={t("pricing")}>{priceIssues.length > 0 && <div className="sync-error" data-price-safety-guard role="alert"><strong>{it ? "Prezzi apparecchi non verificati: report cliente bloccato" : "Unverified luminaire prices: customer report blocked"}</strong>{priceIssues.map((issue) => <p key={issue.groupId}>{issue.groupName}: {issue.productName} · {issue.override} € {it ? "prezzo progetto" : "project price"} / {issue.catalogue} € {it ? "catalogo" : "catalogue"} · {it ? "seleziona un metodo" : "choose a resolution"} <button type="button" onClick={() => update(["groups",issue.index],assignGroupUnitPrice(p.groups[issue.index],null))}>{it ? "Usa prezzo catalogo" : "Use catalogue price"}</button> <button type="button" onClick={() => update(["groups",issue.index],assignGroupUnitPrice(p.groups[issue.index],p.groups[issue.index].projectLedPrice))}>{it ? "Conferma prezzo speciale per questo prodotto" : "Confirm special price for this product"}</button></p>)}</div>}{p.importedCommercial && <><div className="assessment go"><div><small>{it ? "Valori ufficiali importati" : "Imported official values"}</small><strong>{it ? "Offerta Noleggio Operativo" : "Noleggio Operativo offer"}</strong></div><p>{it ? `CAPEX ufficiale ${money(p.assumptions.officialOfferCapex)} · OPEX servizi/anno ${money(p.assumptions.officialAnnualOpex)} · Canone tutto incluso/anno ${money(p.assumptions.allInclusiveAnnualPayment)} · Pagamenti totali ${money(p.importedCommercial.totalCustomerPayments || p.assumptions.allInclusiveAnnualPayment * p.assumptions.financingYears)}` : `Official CAPEX ${money(p.assumptions.officialOfferCapex)} · Service OPEX/year ${money(p.assumptions.officialAnnualOpex)} · All-inclusive/year ${money(p.assumptions.allInclusiveAnnualPayment)} · Total payments ${money(p.importedCommercial.totalCustomerPayments || p.assumptions.allInclusiveAnnualPayment * p.assumptions.financingYears)}`}</p></div><p className="hint">{it ? "La tabella sottostante è un controllo di catalogo; non sostituisce i valori ufficiali importati." : "The table below is a catalogue control calculation; it does not replace the imported official values."}</p></>}<div className="table-scroll"><table><thead><tr>{[it ? "Componente" : "Component",it ? "Quantità" : "Quantity",it ? "Prezzo catalogo" : "Catalogue price",it ? "Costo" : "Cost",it ? "Prezzo progetto" : "Project override",it ? "Vendite totali" : "Total sales",it ? "Margine" : "Margin"].map((x) => <th key={x}>{x}</th>)}</tr></thead><tbody>{rows.map((x,i) => { const sale = x.q ? x.total/x.q : 0, margin = x.total - (x.costTotal ?? x.q*(x.cost || 0)); const override = x.productId ? p.pricing.overrides[x.productId]?.[x.key] : x.assumptionKey ? p.assumptions[x.assumptionKey] : null; return <tr key={`${x.id}-${i}`}><td>{x.label}</td><td>{formatNumber(x.q,p.language)}</td><td>{x.percent ? formatPercent(x.cat,p.language) : money(x.cat)}</td><td>{x.percent ? formatPercent(x.cost,p.language) : money(x.cost)}</td><td>{x.groupIndex != null ? <NumericInput value={p.groups[x.groupIndex].projectLedPrice} placeholder={formatInputNumber(x.cat,p.language)} onChange={(v) => update(["groups",x.groupIndex],assignGroupUnitPrice(p.groups[x.groupIndex],v === "" ? null : v))} /> : x.productId || x.assumptionKey ? <NumericInput value={override ?? ""} placeholder={formatInputNumber(x.cat,p.language)} onChange={(v) => x.productId ? setProductOverride(x,v) : update(["assumptions",x.assumptionKey],v)} /> : money(sale)}</td><td>{money(x.total)}</td><td className={margin < 0 ? "negative" : "positive"}>{money(margin)}</td></tr>; })}</tbody></table></div><div className="summary-line"><span>{t("capex")}</span><strong>{money(r.totalCapex)}</strong></div><div className="summary-line"><span>{t("annualOpex")}</span><strong>{money(r.totalAnnualOpex)}</strong></div><p className="hint">{it ? "I prezzi specifici del progetto non modificano i valori del catalogo." : "Project-specific prices do not modify catalogue defaults."}</p></Card>;
}

const assumptionGroups = (t) => [[t("technical"),[["operatingHours",t("operatingHours")],["energyPrice",t("energyPrice")],["sapFactor",t("sapFactor")],["mhFactor",t("mhFactor")],["mercuryFactor",t("mercuryFactor")],["co2KgPerKwh",t("co2Factor")]]],[t("savings"),[["cloPercent",t("cloPercent")],["powerAidPercent",t("powerAidPercent")],["powerAidCustomerFeePercent",t("powerAidCustomerFee")],["powerAidSupplierSharePercent",t("powerAidSupplierShare")],["existingMaintenance",t("existingMaintenance")],["newMaintenance",t("newMaintenance")]]],[t("financial"),[["serviceAgreementPeriod",t("serviceAgreementPeriod")],["powerAidServicePeriod",t("powerAidServicePeriod")],["financingPeriod",t("financingPeriod")],["analysisPeriod",t("analysisPeriod")],["interestRate",t("interestRate")],["allInclusiveAnnualPayment",t("allInclusiveAnnualPayment")],["upfrontPayment",t("upfrontPayment")],["energyEscalation",t("energyEscalation")],["opexEscalation",t("opexEscalation")],["discountRate",t("discountRate")]]],[t("freight"),[["freightCostPerLamp",t("freightCost")],["freightSalesPerLamp",t("freightSales")]]]];
function Assumptions({ p, r, update }) { const t = useT(p.language); const s = (key, ...args) => sectionT(p.language, key, ...args); const type = p.assumptions.dealType || "cash"; return <div className="cards-grid">{assumptionGroups(t).map(([title,fields],index) => <Card title={title} key={title}><div className="form-grid">{index === 2 && <><Field label={t("dealType")} value={type} onChange={(v) => update(["assumptions","dealType"],v)}><option value="cash">{t("cashDeal")}</option><option value="noleggio_operativo">{t("noleggioOperativo")}</option><option value="finance">{t("financeSolution")}</option></Field>{type !== "cash" && <Field label={t("rateProfile")} value={p.assumptions.rateProfileId || "custom"} onChange={(v) => update(["assumptions","rateProfileId"],v)}>{RATE_PROFILES.map((profile) => <option key={profile.id} value={profile.id}>{profile.label}{profile.annualRate == null ? "" : ` · ${profile.annualRate}%`}</option>)}</Field>}</>}{fields.filter(([k]) => type !== "cash" || !["financingPeriod","interestRate"].includes(k)).filter(([k]) => type === "noleggio_operativo" || k !== "allInclusiveAnnualPayment").map(([k,l]) => <Field key={k} label={l} value={k === "analysisPeriod" ? p.assumptions.serviceAgreementPeriod : p.assumptions[k]} disabled={k === "analysisPeriod" || (!p.solution.powerAidEnabled && ["powerAidPercent","powerAidCustomerFeePercent","powerAidSupplierSharePercent"].includes(k))} onChange={(v) => update(["assumptions",k],v)} />)}</div></Card>)}{type === "finance" && <ScenarioOptimizerPanel key={p.id} project={p} isAgent={false} />}<VatSettings p={p} r={r} update={update} /><ExistingDimmingCard p={p} r={r} update={update} /></div>; }
function ExistingDimmingCard({ p, r, update }) { const s = (key, ...args) => sectionT(p.language, key, ...args); const [dimmingTechnology,setDimmingTechnology] = useState("ALL"); const [dimmingWattage,setDimmingWattage] = useState("ALL"); const dimmingTargets = p.groups.map((group,index) => ({group,index})).filter(({group}) => dimmingTechnology === "ALL" || group.technology === dimmingTechnology).filter(({group}) => dimmingWattage === "ALL" || String(group.existingWattage) === dimmingWattage); const dimmingWattages = [...new Set(p.groups.filter((group) => dimmingTechnology === "ALL" || group.technology === dimmingTechnology).map((group) => String(group.existingWattage)))].sort((a,b) => numberValue(a)-numberValue(b)); const applyVisibleDimmingProfile = () => { const source = dimmingTargets[0]?.group; if (!source) return; const keys = ["existingDimmingProfile","existingDimmingMethod","existingDimmingPercent","existingFullPowerHours","existingReducedHours","existingReducedLoadPercent","existingDriverType","existingDimmingNote"]; const targetIndexes = new Set(dimmingTargets.map(({index}) => index)); update(["groups"],p.groups.map((group,index) => targetIndexes.has(index) ? { ...group, ...Object.fromEntries(keys.map((key) => [key,source[key]])), existingSystemFactor: source.existingSystemFactor } : group)); }; return <Card className="dimming-card" title={s("dimmingTitle")}><div className="dimming-profile-strategy" data-testid="retain-fixed-dimming"><label style={{display:"flex",alignItems:"center",gap:9,fontWeight:700}}><input type="checkbox" checked={p.solution.retainExistingFixedDimming === true} onChange={(event) => update(["solution","retainExistingFixedDimming"],event.target.checked)} />{p.language === "it" ? "Mantenere la dimmerazione fissa esistente anche dopo l'upgrade LED" : p.language === "da" ? "Viderefør eksisterende fast dæmpning på de nye LED" : p.language === "es" ? "Mantener la regulación fija existente en los LED nuevos" : "Retain the existing fixed dimming profile on upgraded LEDs"}</label><p className="hint">{p.language === "it" ? "Confronto a parità di profilo: la dimmerazione già acquisita si applica ai nuovi LED solo se riproducibile con i driver selezionati. CLO viene dopo; Adaptive Dimming si calcola solo sul consumo residuo dopo profilo fisso e CLO. Il profilo fisso non garantisce di per sé la conformità illuminotecnica; Adaptive Dimming adatta la classe al traffico reale, previa verifica UNI 11248/EN 13201 e delle condizioni dell'impianto." : p.language === "da" ? "Retfærdig sammenligning: Den eksisterende dæmpning videreføres kun, hvis de nye drivere understøtter den. CLO beregnes derefter; Adaptive Dimming's merbesparelse først efter fast dæmpning og CLO. Fast dæmpning garanterer ikke normoverholdelse. Trafikadaptiv styring skal verificeres efter relevante belysningskrav." : p.language === "es" ? "Comparación equivalente: el perfil existente solo se mantiene cuando los nuevos controladores lo permiten. CLO y luego Adaptive Dimming se calculan sobre el consumo restante; la regulación fija no garantiza por sí sola el cumplimiento normativo." : "Like-for-like comparison: retain the existing fixed profile only if supported by the new drivers. CLO then Adaptive Dimming apply sequentially; fixed schedules alone do not ensure lighting compliance. Validate traffic-adaptive regulation against applicable lighting requirements."}</p></div><div className="dimming-bulk"><label><span>{s("filterTechnology")}</span><select value={dimmingTechnology} onChange={(event) => { setDimmingTechnology(event.target.value); setDimmingWattage("ALL"); }}><option value="ALL">{s("all")}</option>{[...new Set(p.groups.map((group) => group.technology))].map((technology) => <option key={technology} value={technology}>{technology}</option>)}</select></label><label><span>{s("filterWattage")}</span><select value={dimmingWattage} onChange={(event) => setDimmingWattage(event.target.value)}><option value="ALL">{s("all")}</option>{dimmingWattages.map((wattage) => <option key={wattage} value={wattage}>{wattage} W</option>)}</select></label><button className="primary" disabled={!dimmingTargets.length} onClick={applyVisibleDimmingProfile}>{s("applyFirstRow", dimmingTargets.length)}</button><small>{s("firstRowNote")}</small></div><div className="table-scroll"><table><thead><tr>{["group","dimmingProfile","method","averageReduction","fullHours","reducedHours","remainingPower","effectiveReduction","systemFactor","driverType","note"].map((key) => <th key={key}>{s(key)}</th>)}</tr></thead><tbody>{p.groups.map((g,i) => { const calculated = r.groupRows.find((row) => row.id === g.id) || {}; const detailed = g.existingDimmingProfile === "fixed" && g.existingDimmingMethod === "profile"; const hourDifference = Math.abs(numberValue(calculated.profileHoursTotal)-numberValue(p.assumptions.operatingHours)); const hoursMismatch = detailed && hourDifference > .1; return <tr key={g.id}><td>{g.name}</td><td><select value={g.existingDimmingProfile} onChange={(e) => update(["groups",i,"existingDimmingProfile"],e.target.value)}><option value="none">{s("none")}</option><option value="fixed">{s("fixed")}</option></select></td><td><select value={g.existingDimmingMethod || "average"} disabled={g.existingDimmingProfile !== "fixed"} onChange={(e) => update(["groups",i,"existingDimmingMethod"],e.target.value)}><option value="average">{s("annualAverage")}</option><option value="profile">{s("hourlyProfile")}</option></select></td><td><NumericInput value={g.existingDimmingPercent} disabled={g.existingDimmingProfile !== "fixed" || detailed} onChange={(v) => update(["groups",i,"existingDimmingPercent"],v)} /></td><td><NumericInput value={g.existingFullPowerHours} disabled={!detailed} onChange={(v) => update(["groups",i,"existingFullPowerHours"],v)} /></td><td><NumericInput value={g.existingReducedHours} disabled={!detailed} onChange={(v) => update(["groups",i,"existingReducedHours"],v)} /></td><td><NumericInput value={g.existingReducedLoadPercent} disabled={!detailed} onChange={(v) => update(["groups",i,"existingReducedLoadPercent"],v)} /></td><td className={hoursMismatch ? "dimming-warning" : "dimming-result"}><strong>{formatNumber(calculated.dimmingPercent || 0,p.language,2)}%</strong>{hoursMismatch && <small>{`${s("totalHours")} ${formatNumber(calculated.profileHoursTotal,p.language)} ≠ ${formatNumber(p.assumptions.operatingHours,p.language)}`}</small>}</td><td><NumericInput value={g.existingSystemFactor || calculated.systemFactor || 1} onChange={(v) => update(["groups",i,"existingSystemFactor"],v)} /></td><td><select value={g.existingDriverType} onChange={(e) => update(["groups",i,"existingDriverType"],e.target.value)}>{[["non_dimmable",s("nonDimmable")],["1_10v","1-10V"],["dali","DALI"],["other",s("other")]].map(([v,l]) => <option key={v} value={v}>{l}</option>)}</select></td><td><input value={g.existingDimmingNote} placeholder="23:00–05:00" onChange={(e) => update(["groups",i,"existingDimmingNote"],e.target.value)} /></td></tr>; })}</tbody></table></div><p className="hint">{s("dimmingHint")}</p></Card>; }

function CustomerSummary({ p, r, money }) { const s = (key) => customerReportT(p.language, key); const cash = customerCashMetrics(r); const cashLabels = customerCashLabels(p.language); const first = r.customerValueRows?.[0]; const monthlySaving = (first?.customerSaving || r.customerAnnualNetBenefit || 0) / 12; const currentMonthly = (first?.currentOperatingCost || 0) / 12; const newMonthly = Math.max(0, currentMonthly - monthlySaving); const upfront = cash.initialInvestment; const serviceOpexMonthly = cash.annualService / 12; const financeCapexMonthly = cash.annualFinancing / 12; const totalMonthly = cash.annualPayment / 12; const positiveFromStart = r.dealType !== "cash" && monthlySaving >= 0; const paymentKpis = r.dealType === "noleggio_operativo" ? [[s("monthlyLaaS"), money(totalMonthly)],[`${s("serviceIncluded")} (${cashLabels.net})`, money(serviceOpexMonthly)]] : r.dealType === "finance" ? [[s("monthlyFinancing"), money(financeCapexMonthly)],[s("serviceMonthly"), money(serviceOpexMonthly)],[s("monthlyPayment"), money(totalMonthly)]] : [[s("serviceMonthly"), money(serviceOpexMonthly)]]; return <Card className="customer-summary-card" title={s("summary")}><div className="kpis customer-summary-kpis"><Kpi label={s("upfront")} value={money(upfront)} /><Kpi label={s("currentMonthly")} value={money(currentMonthly)} />{paymentKpis.map(([label,value]) => <Kpi key={label} label={label} value={value} />)}<Kpi label={s("newMonthly")} value={money(newMonthly)} /><Kpi label={s("monthlySaving")} value={money(monthlySaving)} /><Kpi label={s("positiveStart")} value={positiveFromStart ? (s("yes")) : s("no")} />{cash.cash && <><Kpi label={cashLabels.breakEven} value={cash.breakEvenYear == null ? "—" : `${cashLabels.year} ${cash.breakEvenYear}`} /><Kpi label={cashLabels.payback} value={cash.payback == null ? "—" : `${formatNumber(cash.payback,p.language,1)} ${cashLabels.years}`} /></>}</div><p className="hint">{customerCashBasis(p,r)}</p><p className="hint">{r.dealType === "noleggio_operativo" ? (s("laasHint")) : r.dealType === "finance" ? (s("financeHint")) : (s("cashHint"))}</p></Card>; }
function Kpis({ p, r, t, money, num }) {
  const s = (key) => businessT(p.language, key);
  const cashDeal = r.dealType === "cash";
  const cash = customerCashMetrics(r);
  const cashLabels = customerCashLabels(p.language);
  const financed = !cashDeal;
  const allInclusive = r.dealType === "noleggio_operativo";
  const luminaires = Math.max(1, r.upgradedQuantity);
  const money2 = (value) => formatMoney(value, p.language, p.project.currency, 2);
  const serviceOpexMonthly = cash.annualService / 12;
  const operationalPaybackLabel = cashDeal ? cashLabels.payback : `${s("payback")} (${cashLabels.net})`;
  const operationalRoiLabel = cashDeal ? cashLabels.roi : `${s("roi")} (${cashLabels.net})`;
  const cashBreakEvenLabel = s("cashBreakEven");
  const customerInitialInvestmentLabel = s("upfront");
  const technicalMetricsTitle = s("technicalTitle");
  const technicalMetricsHint = s("technicalHint");
  const breakEvenValue = cash.breakEvenYear == null ? t("notAvailable") : `${s("year")} ${cash.breakEvenYear}`;
  const firstYearCashPositive = cash.positiveFirstYear;
  const customerInitialInvestment = cash.initialInvestment;
  const adaptiveDimmingFeeLabel = allInclusive
    ? s("adaptiveFeeInclusive")
    : r.dealType === "finance"
      ? s("adaptiveFeeOpex")
      : s("adaptiveFee");
  const paymentKpis = allInclusive
    ? [[s("monthlyLaaS"), money2(r.monthlyPayment)], [`${s("monthlyOpexIncluded")} (${cashLabels.net})`, money2(serviceOpexMonthly)], [s("monthlyPerLuminaire"), money2(r.monthlyPayment / luminaires)]]
    : r.dealType === "finance"
      ? [[s("monthlyCapexFinance"), money2(cash.annualFinancing / 12)], [s("monthlyServiceOpex"), money2(serviceOpexMonthly)], [s("totalMonthly"), money2(r.monthlyPayment)], [s("totalPerLuminaire"), money2(r.monthlyPayment / luminaires)]]
      : [[s("monthlyServiceOpex"), money2(serviceOpexMonthly)]];
  const list = [
    [cashDeal ? cashLabels.initial : customerInitialInvestmentLabel, money(customerInitialInvestment)],
    ...paymentKpis,
    [allInclusive ? `${s("annualOpexPerLuminaire")} (${cashLabels.net})` : s("annualOpexPerLuminaire"), money2(cash.annualService / luminaires)],
    ...(r.powerAidEnabled ? [[adaptiveDimmingFeeLabel, money2(r.powerAidCustomerFee)], [s("netAdaptive"), money2(r.powerAidCustomerNetBenefit), "positive"]] : []),
    [t("annualNet"), money(r.customerAnnualNetBenefit)],
    ...(cashDeal
      ? [[operationalPaybackLabel, cash.payback == null ? t("notAvailable") : `${num(cash.payback, 1)} ${t("years")}`], [operationalRoiLabel, formatPercent(cash.roiPercent, p.language)], [cashBreakEvenLabel, breakEvenValue]]
      : [[s("positiveYear"), firstYearCashPositive ? t("yes") : t("no")]]),
    [`${t("npv")} – ${r.analysisPeriod} ${t("years")}`, money(r.npv)],
    [`${t("lifecycle")} – ${r.analysisPeriod} ${t("years")}`, money(r.lifecycleResult)],
    [s("wholeReduction"), formatPercent(r.energyReductionPercent, p.language)],
    [s("upgradedReduction"), formatPercent(r.upgradedEnergyReductionPercent, p.language)],
    [t("co2Reduction"), `${num(r.co2ReductionKg / 1000, 1)} t`],
  ];
  return <>
    <div className="kpis">{list.map(([l, v, c]) => <div className={`kpi ${c || ""}`} key={l}><span>{l}</span><strong>{v}</strong></div>)}</div><p className="hint">{customerCashBasis(p,r)}</p>
    {financed && <Card title={technicalMetricsTitle}>
      <div className="breakdown">
        <div><span>{operationalPaybackLabel}</span><span></span><strong>{r.payback == null ? t("notAvailable") : `${num(r.payback, 1)} ${t("years")}`}</strong></div>
        <div><span>{operationalRoiLabel}</span><span></span><strong>{formatPercent(r.roiPercent, p.language)}</strong></div>
      </div>
      <p className="hint">{technicalMetricsHint}</p>
    </Card>}
  </>;
}
function Business({ p, r, t, money, num, isAgent = false }) { const s = (key, ...args) => businessT(p.language, key, ...args); const allInclusive = r.dealType === "noleggio_operativo"; const opexLabel = allInclusive ? s("annualOpexIncluded") : t("annualOpex"); const paymentLabel = allInclusive ? s("annualAllInclusive") : s("annualFinance"); const paymentValue = allInclusive ? r.allInclusiveAnnualPayment : r.financingAnnualPayment; const assessmentText = s("assessment", r.analysisPeriod); return <><div className={`assessment ${r.customerDecisionStatus.toLowerCase()}`}><div><small>{t("preliminary")}</small><h2>{r.customerDecisionStatus.replace("_","-")}</h2></div><p>{assessmentText}</p></div><Kpis p={p} r={r} t={t} money={money} num={num} /><VatSummaryCard p={p} r={r} isAgent={isAgent} /><div className="two-col"><Card title={s("waterfall")}><Breakdown money={(v) => `${num(v)} kWh`} number={num} rows={[[s("nominalConsumption"),1,r.nominalSystemKwh],[s("fixedDimming"),1,r.existingDimmingSavingKwh],[t("baseline"),1,r.baselineKwh],[s("selectedBaseline"),1,r.upgradedBaselineKwh],[s("unchangedConsumption"),1,r.notUpgradedBaselineKwh],[s("ledConsumption"),1,r.ledKwh],[t("ledSaving"),1,r.ledSavingKwh],[t("cloSaving"),1,r.cloSavingKwh],[s("afterClo"),1,r.afterCloKwh],[t("powerSaving"),1,r.powerAidSavingKwh],[t("final"),1,r.finalKwh],[s("upgradedFinal"),1,r.upgradedFinalKwh]]} /></Card><Card title={s("annualBenefits")}><Breakdown money={money} number={num} rows={[[s("energySaving"),1,r.energySaving],[t("maintenanceSaving"),1,r.maintenanceSaving],[s("totalBenefit"),1,r.grossBenefit],[s("fixedAnnualOpex"),1,r.fixedAnnualOpex],...(r.powerAidEnabled ? [[s("adaptiveFee"),1,r.powerAidCustomerFee]] : []),...(r.dealType === "cash" ? [] : [[paymentLabel,1,paymentValue]]),[t("annualNet"),1,r.customerAnnualNetBenefit]]} /></Card></div>{r.powerAidEnabled && <Card title={s("adaptiveValue")}><p className="hint poweraid-explanation">{s("adaptiveHint")}</p><div className="poweraid-value-grid"><div><span>{s("savingWithoutAdaptive")}</span><strong>{money(r.energySavingWithoutPowerAid)}</strong></div><div><span>{s("savingWithAdaptive")}</span><strong>{money(r.energySaving)}</strong></div><div><span>{s("incrementalAdaptive")}</span><strong>{money(r.powerAidGrossSavingEUR)}</strong></div><div><span>{s("adaptiveFee")}</span><strong>{money(r.powerAidCustomerFee)}</strong></div><div className="poweraid-net"><span>{s("additionalNetBenefit")}</span><strong>{money(r.powerAidCustomerNetBenefit)}</strong></div></div></Card>}</>; }

function InternalReport({ p, r, update, money }) { const it = p.language === "it"; const sale = r.financeReceivablesSale; const internalRevenue = r.vimaluxRevenue ?? r.totalContractRevenue; const internalCosts = r.vimaluxDirectCosts ?? r.totalDirectCosts; const pct = (v) => formatPercent(v,p.language); const fields = [["agent1Name",it ? "Agente / consulente 1" : "Agent / consultant 1"],["agent1CommissionPercent",it ? "Commissione agente 1 (%)" : "Agent 1 commission (%)"],["agent2Name",it ? "Agente / consulente 2" : "Agent / consultant 2"],["agent2CommissionPercent",it ? "Commissione agente 2 (%)" : "Agent 2 commission (%)"],["dutyCost",it ? "Duty / dazi (€)" : "Duty (€)"],["warrantyReservePercent",it ? "Riserva garanzia (%)" : "Warranty reserve (%)"],["fundingCostPercent",sale ? (it ? "Tasso acquisto partner (% annuo nominale)" : "Partner purchase rate (nominal annual %)") : (it ? "Costo finanziamento (%)" : "Funding cost (%)")],...(sale ? [["financeTransferFee",it ? "Commissioni cessione (€ netto IVA)" : "Receivables transfer fees (excl. VAT)"]] : []),["otherDirectCosts",it ? "Altri costi diretti" : "Other direct costs"],["minimumMarginPercent",it ? "Margine minimo GO (%)" : "Minimum GO margin (%)"]]; const costs = [[it ? "Costo prodotti e implementazione" : "Products and implementation",Math.max(0,r.capexDirectCost-r.freightCost)],[it ? "Trasporto / logistica" : "Freight / logistics",r.freightCost],[it ? "OPEX del contratto" : "Contract OPEX",r.contractOpexCost],[it ? "Duty / dazi" : "Duty",r.dutyCost],[`${p.assumptions.agent1Name || (it ? "Agente 1" : "Agent 1")} · ${pct(p.assumptions.agent1CommissionPercent)}`,r.agent1CommissionCost],[`${p.assumptions.agent2Name || (it ? "Agente 2" : "Agent 2")} · ${pct(p.assumptions.agent2CommissionPercent)}`,r.agent2CommissionCost],[it ? "Commissioni totali" : "Total commissions",r.commissionCost],[it ? "Riserva garanzia" : "Warranty reserve",r.warrantyReserve],[sale ? (it ? "Commissioni cessione" : "Receivables transfer fees") : (it ? "Costo finanziamento" : "Financing cost"),sale ? sale.transferFee : r.financingCost],[it ? "Altri costi diretti" : "Other direct costs",p.assumptions.otherDirectCosts],[it ? "Costi diretti totali" : "Total direct costs",internalCosts]]; return <>{sale && <Card title={it ? "Cessione della sola quota finanziamento" : "Sale of financing receivables only"}><Breakdown money={money} number={(v) => v} rows={[[it ? "Valore nominale rate cedute" : "Nominal assigned instalments",1,sale.nominal],[it ? "Valore attuale lordo / prezzo di acquisto" : "Gross present value / purchase price",1,sale.grossProceeds],[it ? "Sconto sulle rate cedute (già incluso nel prezzo)" : "Receivables discount (already reflected in price)",1,sale.discount],[it ? "Commissioni cessione" : "Transfer fees",1,sale.transferFee],[it ? "Incasso netto upfront dal partner" : "Net upfront partner proceeds",1,sale.netProceeds],[it ? "Anticipo cliente" : "Customer upfront payment",1,Number(p.assumptions.upfrontPayment || 0)],[it ? "Incasso iniziale totale VIMALUX" : "Total initial VIMALUX cash receipt",1,r.vimaluxUpfrontCash],[it ? "Ricavi servizi trattenuti da VIMALUX" : "Service revenue retained by VIMALUX",1,r.contractOpexRevenue]]} /><p className="hint">{it ? "Stima al netto IVA: rate mensili posticipate; tasso annuo nominale diviso 12. Solo la quota finanziamento viene ceduta. CMS e Adaptive Dimming restano a VIMALUX. Commissioni escluse dal prezzo lordo e dedotte una sola volta nei costi. Il prezzo definitivo deve essere confermato dal partner." : "Estimate excluding VAT: monthly payments in arrears; nominal annual rate divided by 12. Only financing instalments are assigned. CMS and Adaptive Dimming remain with VIMALUX. Fees are excluded from gross price and deducted once in costs. Final purchase price must be confirmed by the partner."}</p></Card>}<div className={`assessment ${r.decisionStatus.toLowerCase()}`}><div><small>{it ? "Valutazione interna VIMALUX" : "Internal VIMALUX assessment"}</small><h2>{r.decisionStatus.replace("_","-")}</h2></div><p>{it ? `Margine netto ${pct(r.netProjectMarginPercent)} · requisito GO ${pct(r.minimumMarginPercent)}` : `Net margin ${pct(r.netProjectMarginPercent)} · GO requirement ${pct(r.minimumMarginPercent)}`}</p></div><div className="kpis"><div className="kpi"><span>{it ? "Ricavi VIMALUX" : "VIMALUX revenue"}</span><strong>{money(internalRevenue)}</strong></div><div className="kpi"><span>{it ? "Costi diretti" : "Direct costs"}</span><strong>{money(internalCosts)}</strong></div><div className="kpi"><span>{it ? "Utile netto progetto" : "Net project profit"}</span><strong className={r.netProjectProfit >= 0 ? "positive" : "negative"}>{money(r.netProjectProfit)}</strong></div><div className="kpi"><span>{it ? "Margine netto" : "Net margin"}</span><strong className={r.netProjectMarginPercent >= r.minimumMarginPercent ? "positive" : "negative"}>{pct(r.netProjectMarginPercent)}</strong></div><div className="kpi"><span>{it ? "Utile per apparecchio" : "Profit per luminaire"}</span><strong>{money(r.netProjectProfit/Math.max(1,r.upgradedQuantity))}</strong></div></div><div className="two-col"><Card title={it ? "Parametri interni" : "Internal parameters"}><div className="form-grid">{fields.map(([key,label]) => <Field key={key} label={label} value={p.assumptions[key]} onChange={(value) => update(["assumptions",key],value)} />)}</div><div className="commission-basis"><div><span>{it ? "Vendita lampade LED" : "LED luminaire sales"}</span><strong>{money(r.ledCapex)}</strong></div><div><span>{it ? "Meno trasporto" : "Less freight"}</span><strong>− {money(r.freightCost)}</strong></div><div><span>{it ? "Meno duty / dazi" : "Less duty"}</span><strong>− {money(r.dutyCost)}</strong></div><div className="commission-basis-total"><span>{it ? "Base commissionabile" : "Commissionable base"}</span><strong>{money(r.commissionableLampSales)}</strong></div></div><p className="hint">{it ? "Questi valori sono interni e non compaiono nel rapporto cliente." : "These values are internal and do not appear in the customer report."}</p></Card><Card title={it ? "Conto economico del progetto" : "Project profit and loss"}><div className="breakdown">{costs.map(([label,value]) => <div key={label}><span>{label}</span><span></span><strong>{money(value)}</strong></div>)}<div><span>{it ? "Ricavi VIMALUX" : "VIMALUX revenue"}</span><span></span><strong>{money(internalRevenue)}</strong></div><div><span>{it ? "Utile netto progetto" : "Net project profit"}</span><span></span><strong className={r.netProjectProfit >= 0 ? "positive" : "negative"}>{money(r.netProjectProfit)}</strong></div></div></Card></div>{r.powerAidEnabled && <Card title={it ? "Economia Adaptive Dimming / Felicity" : "Adaptive Dimming / Felicity economics"}><div className="poweraid-common"><span>{it ? "Risparmio incrementale cliente" : "Customer incremental saving"}</span><strong>{money(r.powerAidGrossSavingEUR)}</strong><span>{it ? `Fee cliente (${pct(p.assumptions.powerAidCustomerFeePercent)})` : `Customer fee (${pct(p.assumptions.powerAidCustomerFeePercent)})`}</span><strong>{money(r.powerAidCustomerFee)}</strong></div><div className="poweraid-partner-grid"><section><h3>VIMALUX</h3><div><span>{it ? "Fee cliente annua" : "Annual customer fee"}</span><strong>{money(r.powerAidCustomerFee)}</strong></div><div><span>{it ? `Meno quota ${resolveAdaptiveDimmingPartner(p) || "partner"}` : `Less ${resolveAdaptiveDimmingPartner(p) || "partner"} share`}</span><strong>− {money(r.powerAidSupplierCost)}</strong></div><div><span>{it ? "Margine lordo annuo" : "Annual gross margin"}</span><strong className="positive">{money(r.powerAidVimaluxMargin)}</strong></div><div><span>{it ? "Margine contratto" : "Contract margin"}</span><strong className="positive">{money(r.powerAidVimaluxContractMargin)}</strong></div><div><span>MRR</span><strong>{money(r.powerAidVimaluxMargin/12)}</strong></div></section><section><h3>{resolveAdaptiveDimmingPartner(p) || "Adaptive Dimming partner"}</h3><div><span>{it ? `Quota del fee (${pct(p.assumptions.powerAidSupplierSharePercent)})` : `Share of fee (${pct(p.assumptions.powerAidSupplierSharePercent)})`}</span><strong>{money(r.powerAidSupplierCost)}</strong></div><div><span>{it ? "Valore annuo / ARR" : "Annual value / ARR"}</span><strong>{money(r.powerAidSupplierCost)}</strong></div><div><span>{it ? "Valore mensile / MRR" : "Monthly value / MRR"}</span><strong>{money(r.powerAidSupplierCost/12)}</strong></div><div><span>{it ? "Valore contratto" : "Contract value"}</span><strong>{money(r.powerAidSupplierContractCost)}</strong></div></section></div></Card>}</>; }
function Report({ p, r, t, money, num }) { const s = (key) => customerReportT(p.language, key); const priceIssues = unverifiedProductPrices(p); const blocked = priceIssues.length > 0; return <><div className="report-actions"><p>{s("notice")}</p>{blocked && <p className="sync-error" role="alert" data-customer-pdf-price-block>{s("unverifiedPriceBlock")} {priceIssues.map((issue) => `${issue.groupName}: ${issue.override} € / ${issue.catalogue} €`).join("; ")}</p>}<button className="primary" disabled={blocked} title={blocked ? "Verify product prices before sharing the report" : ""} onClick={() => { if (!blocked) generateCustomerPdf(p,r); }}>{s("download")}</button></div><div className="report-preview"><div className="report-head"><b>VIMALUX Intelligence</b><h2>{s("preliminaryTitle")}</h2><span>{p.project.businessCaseId} · {p.customer.name || "—"} · {p.project.date}</span></div><h3>{s("executive")}</h3><CustomerSummary p={p} r={r} money={money} /><p className="conclusion">{t(r.customerDecisionStatus)}</p><CustomerEnergyBreakdown project={p} result={r} num={num} money={money} /><CustomerValueChart p={p} r={r} money={money} /><section className="advanced-customer-economics cashflow-visible"><h3>{s("cashflowTitle")}</h3><p className="hint">{s("cashflowHint")}</p><CashTable p={p} r={r} money={money} /></section><p className="disclaimer">{s("disclaimer")}</p></div></>; }
function CustomerValueChart({ p, r, money }) { const s = (key, ...args) => customerReportT(p.language, key, ...args); const rows = r.customerValueRows || []; const first = rows[0]; const firstCash = r.cashFlowRows?.[0] || {}; if (!first) return null; const phaseKey = (row) => `${Boolean(row?.cmsActive)}|${Boolean(row?.powerAidActive)}|${Number(row?.investmentPayment || 0) > 0}`; const buildDashboardYearOneScenario = (row) => { const currentOperatingCost = Number(first.currentOperatingCost || 0); const cmsActive = Boolean(row?.cmsActive); const powerAidActive = cmsActive && Boolean(row?.powerAidActive); const ledSaving = Number(firstCash.ledEnergySavingEUR || 0); const cloSaving = cmsActive ? Number(firstCash.cloSavingEUR || 0) : 0; const maintenanceSaving = cmsActive ? Number(r.maintenanceSaving || 0) : 0; const powerAidSaving = powerAidActive ? Number(firstCash.powerAidGrossSavingEUR || 0) : 0; const grossBenefit = ledSaving + cloSaving + maintenanceSaving + powerAidSaving; const fixedServiceOpex = cmsActive ? Number(r.fixedAnnualOpex || 0) : 0; const powerAidFee = powerAidActive ? Number(firstCash.powerAidCustomerFee || 0) : 0; const servicePayment = r.dealType === "noleggio_operativo" ? 0 : fixedServiceOpex + powerAidFee; const investmentPayment = Number(row?.investmentPayment || 0); const futureOperatingCost = Math.max(0, currentOperatingCost - grossBenefit); const customerSaving = grossBenefit - servicePayment - investmentPayment; return { currentOperatingCost, futureOperatingCost, servicePayment, investmentPayment, customerSaving, cmsActive, powerAidActive }; }; const segments = (display) => { const values = { future: display.futureOperatingCost, service: display.servicePayment, payment: display.investmentPayment, saving: display.customerSaving }; return Object.entries(values).map(([key,value]) => ({ key, value, pct: display.currentOperatingCost ? value / display.currentOperatingCost * 100 : 0 })); }; const phases = []; let startIndex = 0; for (let index = 1; index <= rows.length; index += 1) { if (index === rows.length || phaseKey(rows[index]) !== phaseKey(rows[startIndex])) { const row = rows[startIndex]; const display = buildDashboardYearOneScenario(row); phases.push({ start: startIndex + 1, end: index, row, display, financing: display.investmentPayment > 0, cmsActive: display.cmsActive, powerAidActive: display.powerAidActive, parts: segments(display) }); startIndex = index; } } const phaseStateLabel = (phase) => phase.cmsActive && phase.powerAidActive ? "CMS + Adaptive Dimming" : phase.cmsActive ? (s("cmsOnly")) : (s("postService")); const partLabel = { future: s("energyMaintenance"), service: "OPEX", payment: s("investment"), saving: s("customerSaving") }; const allConfiguredServicesFullPeriod = Boolean(r.cmsEnabled) && r.serviceAgreementPeriod >= r.analysisPeriod && (!r.powerAidEnabled || r.powerAidServicePeriod >= r.analysisPeriod); return <section className="customer-value-chart"><h3>{s("chartTitle",r.analysisPeriod)}</h3><p className="chart-intro">{s("chartIntro")}</p><div className="value-period-plot"><div className="value-period-current"><div className="value-summary-bar"><span className="value-current" style={{height:"100%"}}><b>100%</b><small>{money(first.currentOperatingCost)}</small></span></div><strong>{s("currentSituation")}</strong></div><div className="value-period-timeline"><div className="value-period-reference">100% · {money(first.currentOperatingCost)} / {s("year")}</div><div className="value-period-phases">{phases.map((phase) => <div className={`value-period-phase ${phase.cmsActive ? "smart-active" : "smart-inactive"}`} style={{flexGrow:phase.end-phase.start+1}} key={phase.start}><div className="value-summary-bar">{phase.parts.map((part) => part.value > 0 && <span key={part.key} className={`value-${part.key}`} style={{height:`${Math.max(0,part.pct)}%`}} title={`${partLabel[part.key]}: ${money(part.value)}`}>{part.pct >= 11 && <><b>{Math.round(part.pct)}%</b><small>{money(part.value)}</small></>}</span>)}</div><strong>{s("years")} {phase.start}{phase.end > phase.start ? `–${phase.end}` : ""}</strong><span>{phase.financing ? `${s("financing")} · ${phaseStateLabel(phase)}` : phaseStateLabel(phase)}</span><b>{money(phase.display.customerSaving)} / {s("year")}</b></div>)}</div></div></div><div className="value-chart-legend"><span><i className="value-future" />{s("energyMaintenance")}</span><span><i className="value-service" />{s("serviceOpex")}</span><span><i className="value-payment" />{s("contractPayment")}</span><span><i className="value-saving" />{s("customerNetSaving")}</span></div>{allConfiguredServicesFullPeriod && <div className="smart-full-period-note">✓ {s("fullPeriod",r.analysisPeriod,r.powerAidEnabled)}</div>}{!allConfiguredServicesFullPeriod && r.cmsEnabled && <div className="smart-full-period-note">{s("serviceTerms",r.serviceAgreementPeriod,r.powerAidEnabled ? r.powerAidServicePeriod : null)}</div>}</section>; }
function CashTable({ p, r, money }) { const allInclusive = r.dealType === "noleggio_operativo"; const s = (key) => customerReportT(p.language, key); const included = s("included"); return <div className="table-scroll"><table><thead><tr>{[s("cashYear"),s("grossBenefit"),"OPEX",allInclusive ? s("allInclusive") : s("payment"),s("netCashflow"),s("cumulative")].map((x) => <th key={x}>{x}</th>)}</tr></thead><tbody><tr><td>0</td><td>{money(0)}</td><td>{money(0)}</td><td>{money(customerCashMetrics(r).initialInvestment)}</td><td>{money(-customerCashMetrics(r).initialInvestment)}</td><td>{money(-customerCashMetrics(r).initialInvestment)}</td></tr>{r.cashFlowRows.map((x) => <tr key={x.year}><td>{x.year}</td><td>{money(x.grossBenefit)}</td><td>{allInclusive ? included : money(x.opex)}</td><td>{money(x.payment)}</td><td>{money(x.netCashFlow)}</td><td>{money(x.cumulative)}</td></tr>)}</tbody></table></div>; }
function Projects({ list, activeId, select, remove, create, importProjectFile, t }) {
  const active = list.filter((p) => !isArchivedProject(p));
  const archived = list.filter(isArchivedProject);
  const archiveLabel = (p) => {
    const reason = String(p.crm?.archiveReason || "").toLowerCase();
    if (reason === "lost") return t("lostProject");
    return t("archivedProject");
  };
  const rows = (items, archivedSection = false) => <div className="project-list">{items.map((p) => {
    const successorCode = archivedSection ? supersededByLabel(list, p) : "";
    return <div key={p.id} className={`project-row ${p.id === activeId ? "selected" : ""}`}>
      <button className="project-select" onClick={() => select(p.id)}>
        <strong>{p.project.name}</strong>
        <span>{p.customer.name || "—"}</span>
        <small>{p.project.businessCaseId}{archivedSection ? ` · ${archiveLabel(p)}` : ""}{successorCode ? ` · ${t("supersededBy")} ${successorCode}` : ""}</small>
      </button>
      {!archivedSection && remove && <button className="danger project-delete" onClick={() => remove(p.id)} aria-label={`${t("remove")} ${p.project.name}`}>{t("remove")}</button>}
    </div>;
  })}</div>;
  return <Card title={t("projects")}>
    {rows(active)}
    {archived.length > 0 && <>
      <h3 style={{marginTop:24,marginBottom:8}}>{t("lostArchived")}</h3>
      <p className="muted">{t("archivedDisclosure")}</p>
      {rows(archived, true)}
    </>}
    {(create || importProjectFile) && <div className="import-actions">{create && <button className="primary" onClick={create}>+ {t("newProject")}</button>}{importProjectFile && <label className="file-button"><input type="file" accept=".xlsx,.xls,.csv" onChange={(e) => { importProjectFile(e.target.files?.[0]); e.target.value = ""; }} />{t("importProjectFile")}</label>}</div>}
    {importProjectFile && <p className="muted">{t("importProjectHelp")}</p>}
  </Card>;
}
function Crm({ projects, active, update, money }) { const totals = pipelineTotals(projects); const stages = pipelineStageTotals(projects); const row = crmMetrics(active); const probability = (value) => formatProbabilityPoints(value,active.language); return <><div className="kpis"><Kpi label="Total TCV" value={money(totals.totalContractValue)} /><Kpi label="Weighted TCV" value={money(totals.weightedTcv)} /><Kpi label="MRR" value={money(totals.monthlyRecurringRevenue)} /><Kpi label="ARR" value={money(totals.annualRecurringRevenue)} /></div><div className="cards-grid">{stages.map((stage) => <Card title={stage.stage[0].toUpperCase()+stage.stage.slice(1)} key={stage.stage}><div className="breakdown"><div><span>Projects</span><span></span><strong>{stage.count}</strong></div><div><span>Average probability</span><span></span><strong>{probability(stage.averageProbability)}</strong></div><div><span>Total TCV</span><span></span><strong>{money(stage.totalContractValue)}</strong></div><div><span>Weighted TCV</span><span></span><strong>{money(stage.weightedTcv)}</strong></div></div></Card>)}</div><Card title={`CRM · ${active.project.name}`}><div className="form-grid"><Field label="Status" value={row.status} onChange={(v) => update(["crm","status"],v)}><option value="lead">Lead</option><option value="qualified">Qualified</option><option value="proposal">Proposal</option><option value="negotiation">Negotiation</option><option value="closing">Closing</option><option value="won">Won</option><option value="lost">Lost</option></Field><Field label="Closing probability (%)" value={row.probability} onChange={(v) => update(["crm","closingProbability"],v)} /><Field label="Total Contract Value" value={active.crm.totalContractValue ?? ""} placeholder={String(row.totalContractValue)} onChange={(v) => update(["crm","totalContractValue"],v === "" ? null : v)} /></div><div className="breakdown"><div><span>Weighted TCV = TCV × probability factor</span><span>{probability(row.probability)}</span><strong>{money(row.weightedTcv)}</strong></div><div><span>Recurring revenue (stored separately)</span><span>ARR</span><strong>{money(row.annualRecurringRevenue)}</strong></div></div></Card></>; }
function Kpi({ label, value }) { return <div className="kpi"><span>{label}</span><strong>{value}</strong></div>; }
function CmsPartnerDashboard({ projects, money }) { const partnerOptions = partnerReportOptions(projects); const [partner,setPartner] = useState(partnerOptions[0]?.key || ""); const selected = partnerOptions.find((entry) => entry.key === partner) || partnerOptions[0]; const activePartner = selected?.partner || ""; const totals = partnerTotals(projects,activePartner,selected?.role); const forecast = growthForecast(totals.arr); return <><Card title="Partners"><div className="form-grid"><Field label="Partner / Role" value={selected?.key || ""} onChange={setPartner}>{partnerOptions.map((entry) => <option key={entry.key} value={entry.key}>{entry.label}</option>)}</Field></div></Card><div className="kpis"><Kpi label="Municipalities" value={totals.municipalities} /><Kpi label="Projects" value={totals.projects} /><Kpi label="Luminaires" value={totals.luminaires} /><Kpi label="LCUs" value={totals.lcus} /><Kpi label="Annual revenue" value={money(totals.annualRevenue)} /><Kpi label="MRR" value={money(totals.mrr)} /><Kpi label="ARR" value={money(totals.arr)} /><Kpi label="Total contract value" value={money(totals.totalContractValue)} /><Kpi label="Pipeline TCV" value={money(totals.pipelineTcv)} /><Kpi label="Weighted TCV" value={money(totals.weightedTcv)} /></div><Card title={(selected?.label || "Partners") + " · Pipeline"}><PartnerTable rows={totals.rows} money={money} /></Card><Card title="Growth forecast · 10% annual"><div className="breakdown">{forecast.map((x) => <div key={x.year}><span>Year {x.year}</span><span></span><strong>{money(x.arr)}</strong></div>)}</div></Card></>; }
function PartnerTable({ rows, money }) { return <div className="table-scroll"><table><thead><tr>{["Municipality","Project","Luminaires","LCUs","Probability","Pipeline TCV","Weighted TCV","Annual revenue","MRR","ARR","Contract years","Contract value"].map((x) => <th key={x}>{x}</th>)}</tr></thead><tbody>{rows.map((x) => <tr key={x.id}><td>{x.municipality}</td><td>{x.project}</td><td>{x.luminaires}</td><td>{x.lcus || 0}</td><td>{formatProbabilityPoints(x.probability)}</td><td>{money(x.pipelineTcv)}</td><td>{money(x.weightedTcv)}</td><td>{money(x.annualRevenue)}</td><td>{money(x.mrr)}</td><td>{money(x.arr)}</td><td>{x.contractYears}</td><td>{money(x.totalContractValue)}</td></tr>)}</tbody></table></div>; }
function PartnerReports({ projects, p, money }) {
  const [scope,setScope] = useState("portfolio");
  const [projectId,setProjectId] = useState(p.id);
  const reportProjects = scope === "project" ? projects.filter((project) => project.id === projectId) : projects;
  const dateLabel = value => value ? new Date(`${value}T12:00:00`).toLocaleDateString(p.language === "it" ? "it-IT" : "en-GB") : "-";
  return <div className="cards-grid">
    <Card className="partner-scope-card" title={p.language === "it" ? "Livello report partner" : "Partner report level"}>
      <div className="partner-scope-controls">
        <Field label={p.language === "it" ? "Vista" : "View"} value={scope} onChange={setScope}>
          <option value="portfolio">{p.language === "it" ? "Portafoglio completo" : "Full portfolio"}</option>
          <option value="project">{p.language === "it" ? "Singolo progetto" : "Single project"}</option>
        </Field>
        {scope === "project" && <Field label={p.language === "it" ? "Progetto" : "Project"} value={projectId} onChange={setProjectId}>
          {projects.map((project) => <option key={project.id} value={project.id}>{project.customer.name || project.project.name} · {project.project.businessCaseId}</option>)}
        </Field>}
      </div>
    </Card>
    {[{ label: "VIMALUX", partner: "VIMALUX", key: "VIMALUX" }, ...partnerReportOptions(reportProjects)].map(({ label, partner, key, role }) => {
      const totals = partnerTotals(reportProjects,partner,role);
      const row = totals.rows[0];
      const cms = role === "CMS";
      return <Card title={label} key={key}>
        <div className="breakdown">
          <div><span>Projects</span><span></span><strong>{totals.projects}</strong></div>
          {scope === "project" && row && <>
            <div><span>{p.language === "it" ? "Progetto" : "Project"}</span><span></span><strong>{row.project}</strong></div>
            {cms && <div><span>{p.language === "it" ? "Firma prevista" : "Expected signing"}</span><span></span><strong>{dateLabel(row.expectedSigningDate)}</strong></div>}
            <div><span>{cms ? "LCU/nodes" : (p.language === "it" ? "Apparecchi" : "Luminaires")}</span><span></span><strong>{cms ? (row.lcus || 0) : row.luminaires}</strong></div>
            {cms && <div><span>{p.language === "it" ? "Prodotti / quantità" : "Products / quantity"}</span><span></span><strong>{(row.products || []).join(" · ") || "-"}</strong></div>}
            <div><span>{cms ? "ARR" : (p.language === "it" ? "Valore annuo" : "Annual value")}</span><span></span><strong>{money(cms ? row.partnerAnnualRevenue : row.annualRevenue)}</strong></div>
          </>}
          {cms
            ? <>
                <div><span>{p.language === "it" ? "Ricavi una tantum" : "One-off revenue"}</span><span></span><strong>{money(totals.oneOffRevenue)}</strong></div>
                <div><span>ARR</span><span></span><strong>{money(totals.partnerAnnualRevenue)}</strong></div>
                <div><span>Partner TCV</span><span></span><strong>{money(totals.partnerContractValue)}</strong></div>
              </>
            : <>
                <div><span>Business value</span><span></span><strong>{money(totals.totalContractValue)}</strong></div>
                <div><span>ARR</span><span></span><strong>{money(totals.arr)}</strong></div>
              </>}
        </div>
        <button className="primary" onClick={() => generatePartnerPdf(partner,reportProjects,p.language,p.project.currency,role)}>{p.language === "it" ? "Genera report" : "Generate report"}</button>
      </Card>;
    })}
  </div>;
}
function Catalogue({ p, update }) { const it = p.language === "it"; const addLed = () => update(["catalogue","led"],[...p.catalogue.led,{id:`led-${uid()}`,brand:"",name:it ? "Nuovo prodotto LED" : "New LED product",wattage:0,lumen:0,costPrice:0,salesPrice:0,active:true}]); const addSmart = () => update(["catalogue","smart"],[...p.catalogue.smart,{id:`smart-${uid()}`,brand:"",name:it ? "Nuovo prodotto Smart" : "New Smart product",type:"LCU",costPrice:0,salesPrice:0,implementationCost:0,implementationSalesPrice:0,annualCost:0,annualSalesPrice:0,active:true}]); const remove = (kind,index) => { if (confirm(it ? "Eliminare questo prodotto dal catalogo?" : "Delete this product from the catalogue?")) update(["catalogue",kind],p.catalogue[kind].filter((_,i) => i !== index)); }; const renderLed = <div className="table-scroll"><table><thead><tr>{["Brand",it ? "Prodotto" : "Product","W","lm",it ? "Costo" : "Cost",it ? "Prezzo standard" : "Standard sales",it ? "Attivo" : "Active",""].map((x) => <th key={x}>{x}</th>)}</tr></thead><tbody>{p.catalogue.led.map((x,i) => <tr key={x.id}><td><input value={x.brand} onChange={(e) => update(["catalogue","led",i,"brand"],e.target.value)} /></td><td><input value={x.name} onChange={(e) => update(["catalogue","led",i,"name"],e.target.value)} /></td><td><NumericInput value={x.wattage} onChange={(v) => update(["catalogue","led",i,"wattage"],v)} /></td><td><NumericInput value={x.lumen} onChange={(v) => update(["catalogue","led",i,"lumen"],v)} /></td><td><NumericInput value={x.costPrice} onChange={(v) => update(["catalogue","led",i,"costPrice"],v)} /></td><td><NumericInput value={x.salesPrice} onChange={(v) => update(["catalogue","led",i,"salesPrice"],v)} /></td><td><input type="checkbox" checked={x.active} onChange={(e) => update(["catalogue","led",i,"active"],e.target.checked)} /></td><td><button className="danger" onClick={() => remove("led",i)}>{it ? "Elimina" : "Delete"}</button></td></tr>)}</tbody></table></div>; const renderSmart = <div className="table-scroll"><table><thead><tr>{["Brand",it ? "Prodotto" : "Product",it ? "Tipo" : "Type",it ? "Costo" : "Cost",it ? "Prezzo standard" : "Standard sales",it ? "Costo implementazione" : "Implementation cost",it ? "Prezzo implementazione" : "Implementation sales",it ? "Costo annuo" : "Annual cost",it ? "Prezzo annuo cliente" : "Annual customer sales",it ? "Attivo" : "Active",""].map((x) => <th key={x}>{x}</th>)}</tr></thead><tbody>{p.catalogue.smart.map((x,i) => <tr key={x.id}><td><input value={x.brand} onChange={(e) => update(["catalogue","smart",i,"brand"],e.target.value)} /></td><td><input value={x.name} onChange={(e) => update(["catalogue","smart",i,"name"],e.target.value)} /></td><td><select value={x.type} onChange={(e) => update(["catalogue","smart",i,"type"],e.target.value)}>{["LCU","Gateway","Antenna","Energy Meter","Other"].map((type) => <option key={type} value={type}>{type}</option>)}</select></td><td><NumericInput value={x.costPrice} onChange={(v) => update(["catalogue","smart",i,"costPrice"],v)} /></td><td><NumericInput value={x.salesPrice} onChange={(v) => update(["catalogue","smart",i,"salesPrice"],v)} /></td><td><NumericInput value={x.implementationCost} onChange={(v) => update(["catalogue","smart",i,"implementationCost"],v)} /></td><td><NumericInput value={x.implementationSalesPrice} onChange={(v) => update(["catalogue","smart",i,"implementationSalesPrice"],v)} /></td><td><NumericInput value={x.annualCost} onChange={(v) => update(["catalogue","smart",i,"annualCost"],v)} /></td><td><NumericInput value={x.annualSalesPrice} onChange={(v) => update(["catalogue","smart",i,"annualSalesPrice"],v)} /></td><td><input type="checkbox" checked={x.active} onChange={(e) => update(["catalogue","smart",i,"active"],e.target.checked)} /></td><td><button className="danger" onClick={() => remove("smart",i)}>{it ? "Elimina" : "Delete"}</button></td></tr>)}</tbody></table></div>; return <><Card title="LED">{renderLed}<button className="primary" onClick={addLed}>+ {it ? "Nuovo prodotto LED" : "New LED product"}</button></Card><Card title="Smart Lighting">{renderSmart}<button className="primary" onClick={addSmart}>+ {it ? "Nuovo prodotto Smart" : "New Smart product"}</button></Card></>; }
function Admin({ p, r, setView, reset, t }) {
  const s = (key) => sectionT(p.language, key);
  const activeLed = p.catalogue.led.filter((product) => product.active).length;
  const activeSmart = p.catalogue.smart.filter((product) => product.active).length;
  const overrides = p.groups.filter((group) => group.projectLedPrice != null).length;
  return <>
    <Card title={t("priceAdmin")}>
      <p className="hint">{s("adminIntro")}</p>
      <div className="admin-grid">
        <div className="admin-tile"><span>{t("catalogue")}</span><strong>{activeLed} LED · {activeSmart} Smart</strong><p>{s("catalogueDetail")}</p><button className="primary" onClick={() => setView("catalogue")}>{s("openCatalogue")}</button></div>
        <div className="admin-tile"><span>{t("pricing")}</span><strong>{overrides} {s("customPrices")}</strong><p>{s("pricingDetail")}</p><button className="primary" onClick={() => setView("pricing")}>{s("openPricing")}</button></div>
        <div className="admin-tile"><span>{t("projects")}</span><strong>{p.project.businessCaseId}</strong><p>{s("projectsDetail")}</p><button className="primary" onClick={() => setView("projects")}>{s("openProjects")}</button></div>
      </div>
    </Card>
    <Card title={s("dataReset")}><p className="hint">{s("dataResetWarning")}</p><button className="danger" onClick={reset}>{t("reset")}</button></Card>
  </>;
}
