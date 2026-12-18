import { calculateBusinessCase } from "./calculations.js";
import { buildBusinessCaseSnapshot } from "./businessCaseSync.js";
import { buildCrmInternalFinancials } from "./crmInternalFinancials.js";
import { syncManualIdentity } from "./manualIdentitySync.js";

const stableUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const placeholderProjectNames = new Set(["nuovo progetto", "new project", "nyt projekt"]);

export function isStableCloudId(value) {
  return stableUuid.test(String(value || ""));
}

export function hasMeaningfulProjectIdentity(project) {
  const customerName = String(project?.customer?.name || "").trim();
  const projectName = String(project?.project?.name || "").trim();
  return Boolean(customerName && projectName && !placeholderProjectNames.has(projectName.toLowerCase()));
}

function legacyProjectId(project) {
  // Keep the original browser-local identity immutable across promotion/reconciliation.
  // A stale render can temporarily carry the display Business Case code as project.id;
  // preferring crm.legacyIntelligenceId makes create_intelligence_draft idempotent and
  // prevents a second cloud Business Case / CRM Opportunity from being created.
  return String(
    project?.crm?.legacyIntelligenceId
      || project?.id
      || project?.project?.businessCaseId
      || ""
  ).trim();
}

export async function persistIntelligenceProject(client, project, profile) {
  const canCreateLinkedCase = ["admin", "vimalux", "sales_manager", "agent"].includes(profile?.role);
  if (
    profile?.role === "agent" &&
    isStableCloudId(project?.id) &&
    String(project?.crm?.agentAccessMode || "").toLowerCase() === "read_only"
  ) return null;

  const result = calculateBusinessCase(project);
  const calculatedAt = project.updatedAt || new Date().toISOString();
  const businessCase = buildBusinessCaseSnapshot(project, calculatedAt);
  const internalFinancial = buildCrmInternalFinancials(project, result);
  const probability = project.crm?.status === "won" ? 100 : Math.min(100, Math.max(0, Number(project.crm?.closingProbability) || 0));
  const commercialSnapshot = {
    schemaVersion: 1,
    calculatedAt,
    dealType: result.dealType,
    offerCapex: result.totalCapex,
    annualRecurringRevenue: result.annualRecurringRevenue,
    totalContractRevenue: result.totalContractRevenue,
    weightedContractRevenue: result.totalContractRevenue * probability / 100,
    customerAnnualPayment: result.customerAnnualPayment,
    customerMonthlyPayment: result.customerMonthlyPayment,
    financingAnnualPayment: result.financingAnnualPayment,
    financingMonthlyPayment: result.financingMonthlyPayment,
    allInclusiveAnnualPayment: result.allInclusiveAnnualPayment,
    contractYears: Math.max(1, Math.round(Number(project.assumptions.contractYears) || 1)),
    financingYears: result.financingYears,
    interestRate: Number(project.assumptions.interestRate) || 0,
    interestRateSnapshot: project.assumptions.interestRateSnapshot || null,
    luminaires: result.totalQuantity,
    lcus: result.lcuQuantity,
    cmsAnnualRevenue: result.cmsRevenue,
    gatewayAnnualRevenue: result.gatewayRecurringRevenue,
    powerAidAnnualRevenue: result.savingsAsAServiceRevenue,
    co2ReductionTons: result.co2ReductionKg / 1000,
  };
  let payload = {
    ...project,
    crm: { ...(project.crm || {}), goStatus: businessCase.goStatus, businessCase },
    commercialSnapshot,
    internalFinancial,
  };
  let caseId = project.crm?.businessCaseRecordId || project.id;
  let crmOpportunityId = project.crm?.opportunityId || "";
  const promotion = { legacyId: project.id };

  if (!isStableCloudId(caseId)) {
    if (!canCreateLinkedCase) return null;
    const legacyId = legacyProjectId(project);
    if (!legacyId) return null;

    // Every newly created Intelligence project gets a durable Business Case draft
    // immediately. CRM Opportunity creation is still deferred until both customer
    // and project identity are meaningful. This prevents manual work from existing
    // only in browser localStorage and disappearing after reload/navigation/deploy.
    const createdDraft = await client.rpc("create_intelligence_draft", {
      legacy_id: legacyId,
      project_payload: payload,
    });
    if (createdDraft.error) throw createdDraft.error;
    caseId = createdDraft.data;
    promotion.caseId = caseId;
  }

  if (
    isStableCloudId(caseId) &&
    !String(crmOpportunityId || "").trim() &&
    hasMeaningfulProjectIdentity(project)
  ) {
    const promoted = await client.rpc("promote_intelligence_draft", {
      case_id: caseId,
      project_payload: { ...payload, crm: { ...(payload.crm || {}), status: "lead" } },
    });
    if (promoted.error) throw promoted.error;
    crmOpportunityId = promoted.data || crmOpportunityId;
    if (crmOpportunityId) {
      payload = {
        ...payload,
        crm: { ...(payload.crm || {}), opportunityId: crmOpportunityId, uniqueProjectId: crmOpportunityId, status: "lead" },
      };
      promotion.crmOpportunityId = crmOpportunityId;
    }
  }

  await syncManualIdentity(client, project, profile, caseId);
  delete payload.manualIdentityEdit;
  const saved = await client.rpc("save_business_case_intelligence", {
    case_id: caseId,
    project_payload: payload,
    calculated_result: businessCase,
  });
  if (saved.error) throw saved.error;
  return { caseId, crmOpportunityId, promotion: promotion.caseId || promotion.crmOpportunityId ? promotion : null };
}
