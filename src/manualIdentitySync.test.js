import test from 'node:test';
import assert from 'node:assert/strict';
import { markManualIdentityEdit, syncManualIdentity } from './manualIdentitySync.js';
const project=()=>({customer:{name:'Customer',province:'PT',region:'Toscana',country:'Italia'},project:{name:'Project'},crm:{opportunityId:'linked'}});
test('only explicit identity-field edits on linked projects are marked',()=>{
  const before=project();
  assert.equal(markManualIdentityEdit(before,before,['customer','name'],'now'),before);
  const next={...before,customer:{...before.customer,name:'Comune Test'}};
  const marked=markManualIdentityEdit(before,next,['customer','name'],'now');
  assert.deepEqual(marked.manualIdentityEdit.edits,{customerName:'Comune Test'});
  assert.equal(marked.manualIdentityEdit.baseline.customerName,'Customer');
  assert.equal(markManualIdentityEdit(before,next,['groups'],'now'),next);
  assert.equal(markManualIdentityEdit({...before,crm:{}},next,['customer','name'],'now'),next);
});
test('identity edits use optimistic baseline, avoid replay and support subsequent edits after save',async()=>{
  const before=project();let current=markManualIdentityEdit(before,{...before,customer:{...before.customer,name:'New'}},['customer','name'],'1');
  const calls=[];const client={rpc:async(name,args)=>{calls.push({name,args});return {data:{...args.expected_identity,...args.edits},error:null};}};
  await syncManualIdentity(client,current,{id:'admin'},'case');await syncManualIdentity(client,current,{id:'admin'},'case');
  assert.equal(calls.length,1);
  current=markManualIdentityEdit(current,{...current,customer:{...current.customer,name:'Newest'}},['customer','name'],'2');
  await syncManualIdentity(client,current,{id:'admin'},'case');
  assert.equal(calls[1].args.expected_identity.customerName,'New');
  assert.equal(calls[1].args.edits.customerName,'Newest');
});
test('rejected identity edits are not acknowledged or silently retried as successful',async()=>{
  const before=project(),changed=markManualIdentityEdit(before,{...before,customer:{...before.customer,name:'New'}},['customer','name'],'1');
  let count=0;const client={rpc:async()=>{count++;return {error:new Error('Project identity changed in CRM')};}};
  await assert.rejects(syncManualIdentity(client,changed,{id:'admin'},'case'),/identity changed/);
  await assert.rejects(syncManualIdentity(client,changed,{id:'admin'},'case'),/identity changed/);
  assert.equal(count,2);
});
test('location edits compare the CRM baseline even when Intelligence supplied a display fallback',()=>{
  const before=project();before.crm.identityBaseline={...before.customer,customerName:'Customer',projectName:'Project',country:''};
  const changed=markManualIdentityEdit(before,{...before,customer:{...before.customer,country:'Danmark'}},['customer','country'],'1');
  assert.equal(changed.manualIdentityEdit.baseline.country,'');
  assert.equal(changed.manualIdentityEdit.edits.country,'Danmark');
});
