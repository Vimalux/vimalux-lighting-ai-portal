const fields = { 'customer.name':'customerName', 'project.name':'projectName', 'customer.province':'province', 'customer.region':'region', 'customer.country':'country' };
export const identityValues = project => ({ customerName:project.customer?.name || '', projectName:project.project?.name || '', province:project.customer?.province || '', region:project.customer?.region || '', country:project.customer?.country || '' });
export function markManualIdentityEdit(previous, next, path, changedAt) {
  const field = fields[path.join('.')];
  if (!field || !previous.crm?.opportunityId) return next;
  const value = String(identityValues(next)[field]).trim();
  if (value === String(identityValues(previous)[field]).trim()) return next;
  const pending = previous.manualIdentityEdit;
  return { ...next, manualIdentityEdit: { baseline:pending?.baseline || previous.crm?.identityBaseline || identityValues(previous), edits:{ ...(pending?.edits || {}), [field]:value }, changedAt } };
}
const clients = new WeakMap();
export async function syncManualIdentity(client, project, profile, caseId) {
  const edit = project.manualIdentityEdit;
  if (!edit || !Object.keys(edit.edits || {}).length || !project.crm?.opportunityId) return;
  if (!clients.has(client)) clients.set(client,new Map());
  const cache=clients.get(client),key=`${profile?.id || ''}:${caseId}`,previous=cache.get(key),fingerprint=JSON.stringify(edit);
  if(previous?.fingerprint===fingerprint)return;
  const response=await client.rpc('update_business_case_identity', { case_id:caseId, edits:edit.edits, expected_identity:previous?.identity || edit.baseline });
  if(response.error)throw response.error;
  cache.set(key,{fingerprint,identity:response.data});
}
