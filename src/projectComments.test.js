import test from 'node:test';
import assert from 'node:assert/strict';
import { addProjectComment, loadProjectComments } from './projectComments.js';
test('Intelligence comments use CRM shared history and actor identity',async()=>{
  const calls=[];
  const client={from:table=>({insert:async row=>{calls.push({table,row});return {error:null};}})};
  const saved=await addProjectComment(client,'shared-project','collaborator','  QA comment  ','it');
  assert.equal(saved.saved,true);assert.equal(calls[0].table,'project_comments');
  assert.deepEqual(calls[0].row,{project_id:'shared-project',author_id:'collaborator',comment_text:'QA comment',language:'it'});
  assert.equal(calls[1].row.user_id,'collaborator');
});
test('RLS rejection reaches caller and does not record a false comment audit',async()=>{
  let calls=0;
  const client={from:()=>({insert:async()=>{calls++;return {error:Error('RLS denied')};}})};
  await assert.rejects(addProjectComment(client,'foreign','agent','QA','da'),/RLS denied/);assert.equal(calls,1);
});
test('audit failure does not turn a saved comment into a retryable failure',async()=>{
  const client={from:table=>({insert:async()=>({error:table==='project_activity'?Error('audit failed'):null})})};
  assert.deepEqual(await addProjectComment(client,'project','agent','QA','en'),{saved:true,activityRecorded:false});
});
test('comment history is scoped to the current linked CRM opportunity',async()=>{
  let scope;
  const client={from:table=>{assert.equal(table,'project_comments');return {select(){return this;},eq(key,value){scope={key,value};return this;},order(){return this;},limit:async()=>({data:[{id:'comment'}]})};}};
  assert.deepEqual(await loadProjectComments(client,'shared'),[{id:'comment'}]);assert.deepEqual(scope,{key:'project_id',value:'shared'});
});
