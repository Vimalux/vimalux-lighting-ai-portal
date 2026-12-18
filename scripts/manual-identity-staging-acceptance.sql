-- Existing staging fixtures only. Every write is rolled back.
begin;
create temp table identity_before as select p.*, b.intelligence_data as case_data,b.result_summary as case_result from public.projects p join public.business_cases b on b.crm_opportunity_id=p.id where p.id='20000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select public.update_business_case_identity('cb82a783-fb94-4923-a4b2-8044ceb452a7','{"customerName":"Comune QA sincronizzato","province":"PT"}',jsonb_build_object('customerName','QA Kommune A','province',''));
reset role;
do $$ begin
  if (select municipality from public.projects where id='20000000-0000-4000-8000-000000000001')<>'Comune QA sincronizzato' then raise exception 'Municipality not synchronized';end if;
  if (select crm_fields->>'customer' from public.business_cases where id='cb82a783-fb94-4923-a4b2-8044ceb452a7')<>'Comune QA sincronizzato' then raise exception 'CRM identity not refreshed';end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
select public.update_business_case_identity('cb82a783-fb94-4923-a4b2-8044ceb452a7','{"customerName":"Comune QA collaboratore"}','{"customerName":"Comune QA sincronizzato"}');
select set_config('request.jwt.claim.sub','61e58620-5881-41f6-be14-6c7f9df77d5d',true);
do $$ begin
  begin perform public.update_business_case_identity('cb82a783-fb94-4923-a4b2-8044ceb452a7','{"customerName":"Forbidden"}','{"customerName":"Comune QA collaboratore"}');raise exception 'Foreign project was editable';
  exception when others then if sqlerrm not like '%not assigned or shared%' then raise;end if;end;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
do $$ begin
  begin perform public.update_business_case_identity('cb82a783-fb94-4923-a4b2-8044ceb452a7','{"customerName":"Stale edit"}','{"customerName":"QA Kommune A"}');raise exception 'Stale identity accepted';
  exception when others then if sqlerrm not like '%identity changed in CRM%' then raise;end if;end;
  begin perform public.update_business_case_identity('cb82a783-fb94-4923-a4b2-8044ceb452a7','{"tcv_eur":"0"}','{"tcv_eur":"0"}');raise exception 'Financial mutation accepted';
  exception when others then if sqlerrm not like '%Unsupported identity field%' then raise;end if;end;
end $$;
reset role;
do $$ begin
 if exists(select 1 from public.projects p join identity_before old on p.id=old.id where row(p.tcv_eur,p.weighted_tcv_eur,p.offer_capex_eur,p.annual_opex_eur,p.co2_tons,p.stage,p.probability,p.assigned_to,p.created_by) is distinct from row(old.tcv_eur,old.weighted_tcv_eur,old.offer_capex_eur,old.annual_opex_eur,old.co2_tons,old.stage,old.probability,old.assigned_to,old.created_by)) then raise exception 'Unrelated project fields changed';end if;
end $$;
rollback;
select 'PASS: admin/collaborator sync, foreign-project denial, conflict denial, financial-field denial, unrelated fields preserved; all fixture changes rolled back' as result;
