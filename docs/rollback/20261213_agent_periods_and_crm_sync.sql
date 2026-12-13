-- Rollback ONLY: restores pre-release production trigger functions.
-- Do not apply as a forward migration. Does not revert previously saved customer data.
begin;
CREATE OR REPLACE FUNCTION public.enforce_agent_project_payload()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  caller_role text;
  caller_name text;
  safe_payload jsonb;
begin
  select role, coalesce(full_name, email, '') into caller_role, caller_name
  from public.profiles where id = (select auth.uid());
  if caller_role = 'agent' then
    if tg_op = 'UPDATE' then
      new.assigned_to := old.assigned_to;
      new.created_by := old.created_by;
    else
      new.assigned_to := (select auth.uid());
      new.created_by := (select auth.uid());
    end if;
    safe_payload := jsonb_strip_nulls(jsonb_build_object(
      'id', new.additional_data->'id', 'customerId', new.additional_data->'customerId',
      'customer', new.additional_data->'customer', 'municipality', new.additional_data->'municipality',
      'project', new.additional_data->'project', 'region', new.additional_data->'region', 'province', new.additional_data->'province',
      'contact', new.additional_data->'contact', 'email', new.additional_data->'email', 'phone', new.additional_data->'phone',
      'leadSource', new.additional_data->'leadSource', 'stage', new.additional_data->'stage', 'closeDate', new.additional_data->'closeDate',
      'lamps', new.additional_data->'lamps', 'existingTechnology', new.additional_data->'existingTechnology', 'approxWatt', new.additional_data->'approxWatt',
      'existingDimmingKnown', new.additional_data->'existingDimmingKnown', 'existingDimmingPct', new.additional_data->'existingDimmingPct',
      'notes', new.additional_data->'notes', 'requestedCommercialModel', new.additional_data->'requestedCommercialModel', 'next', new.additional_data->'next',
      'opportunityId', new.additional_data->'opportunityId', 'businessCaseId', new.additional_data->'businessCaseId',
      'authoritativeSource', new.additional_data->'authoritativeSource', 'preliminaryBusinessCaseSource', new.additional_data->'preliminaryBusinessCaseSource',
      'existingInstallation', new.additional_data->'existingInstallation', 'assumptions', new.additional_data->'assumptions',
      'offer', jsonb_strip_nulls(jsonb_build_object(
        'lamps', new.additional_data->'offer'->'lamps', 'financingModel', new.additional_data->'offer'->'financingModel',
        'financingYears', new.additional_data->'offer'->'financingYears', 'contractYears', new.additional_data->'offer'->'contractYears',
        'analysisYears', new.additional_data->'offer'->'analysisYears', 'source', new.additional_data->'offer'->'source'
      )),
      'assignedTo', to_jsonb(new.assigned_to), 'assignedToDisplayName', (select coalesce(full_name,email,'') from public.profiles where id=new.assigned_to),
      'createdBy', to_jsonb(new.created_by),
      'createdByDisplayName', (select coalesce(full_name, email, '') from public.profiles where id = new.created_by)
    ));
    if tg_op = 'UPDATE' then
      safe_payload := jsonb_set(safe_payload, '{offer}',
        coalesce(old.additional_data->'offer','{}'::jsonb) || coalesce(safe_payload->'offer','{}'::jsonb), true);
    end if;
    new.additional_data := case when tg_op = 'UPDATE' then coalesce(old.additional_data, '{}'::jsonb) || safe_payload else safe_payload end;
    new.recommendation := case when tg_op = 'UPDATE' then old.recommendation else null end;
    new.tcv_eur := case when tg_op = 'UPDATE' then old.tcv_eur else 0 end;
    new.weighted_tcv_eur := case when tg_op = 'UPDATE' then old.weighted_tcv_eur else 0 end;
    new.offer_capex_eur := case when tg_op = 'UPDATE' then old.offer_capex_eur else 0 end;
    new.annual_opex_eur := case when tg_op = 'UPDATE' then old.annual_opex_eur else 0 end;
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.guard_agent_intelligence_assumptions()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  caller_role text;
  before_assumptions jsonb;
  after_assumptions jsonb;
  official jsonb;
  protected_key text;
begin
  if auth.uid() is null then return new; end if;
  select role into caller_role from public.profiles where id = auth.uid();
  if caller_role is distinct from 'agent' then return new; end if;

  select "values" into official from public.intelligence_default_settings where id = 'global';
  if official is null then raise exception 'Global Intelligence defaults unavailable'; end if;
  after_assumptions := coalesce(new.intelligence_data->'assumptions', '{}'::jsonb);
  if tg_op = 'UPDATE' then
    before_assumptions := coalesce(old.intelligence_data->'assumptions', '{}'::jsonb);
  else
    before_assumptions := official;
  end if;

  for protected_key in select jsonb_object_keys(official)
  loop
    if protected_key in ('energyPrice', 'operatingHours', 'dealType',
      'financingPeriod', 'serviceAgreementPeriod', 'powerAidServicePeriod') then
      continue;
    end if;
    if after_assumptions ? protected_key and
      after_assumptions->protected_key is distinct from
      coalesce(before_assumptions->protected_key, official->protected_key) then
      raise exception 'Agent cannot change admin-controlled assumption %', protected_key;
    end if;
  end loop;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.sync_business_case_result_to_crm_project()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  project_data jsonb;
  energy_price numeric;
  annual_energy_saving numeric;
begin
  if new.crm_opportunity_id is null then
    return new;
  end if;

  select coalesce(additional_data, '{}'::jsonb)
    into project_data
  from public.projects
  where id = new.crm_opportunity_id
  for update;

  if project_data is null then
    return new;
  end if;

  project_data := jsonb_set(project_data, '{businessCase}', coalesce(new.result_summary, '{}'::jsonb), true);
  project_data := jsonb_set(
    project_data,
    '{businessCaseSync}',
    jsonb_build_object(
      'sync_source', new.sync_source,
      'sync_version', new.sync_version,
      'last_synced_at', new.last_synced_at
    ),
    true
  );

  if new.result_summary ? 'partnerCommercial'
     and jsonb_typeof(new.result_summary->'partnerCommercial') = 'object' then
    project_data := jsonb_set(project_data, '{partnerCommercial}', new.result_summary->'partnerCommercial', true);
  end if;

  if new.result_summary ? 'npv' and nullif(new.result_summary->>'npv', '') is not null then
    project_data := jsonb_set(
      project_data,
      '{npv}',
      to_jsonb((new.result_summary->>'npv')::numeric),
      true
    );
  end if;

  energy_price := nullif(new.intelligence_data #>> '{assumptions,energyPrice}', '')::numeric;
  if new.result_summary ? 'energySavingKwh'
     and nullif(new.result_summary->>'energySavingKwh', '') is not null
     and energy_price is not null then
    annual_energy_saving := (new.result_summary->>'energySavingKwh')::numeric * energy_price;
    project_data := jsonb_set(project_data, '{energySaving}', to_jsonb(annual_energy_saving), true);
  end if;

  update public.projects
  set additional_data = project_data,
      updated_at = now()
  where id = new.crm_opportunity_id;

  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.sync_crm_identity_to_business_case()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare next_identity jsonb;
begin
  next_identity := public.crm_business_case_identity(new);
  update public.business_cases set
    crm_fields = next_identity, customer_id = coalesce(nullif(new.additional_data->>'customerId',''),customer_id),
    assigned_to = new.assigned_to, sync_source = 'crm', sync_version = sync_version + 1,
    last_synced_at = now(), crm_last_synced_at = now(), updated_at = now()
  where crm_opportunity_id = new.id and crm_fields is distinct from next_identity;
  return new;
end;
$function$;
commit;
