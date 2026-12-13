-- VIMALUX SAFE RELEASE: authoritative Intelligence-to-CRM writeback.
-- Direct Agent CRM writes remain protected; no customer data migration.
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
  authoritative_case public.business_cases%rowtype;
  intelligence_writeback boolean := false;
  synced_key text;
begin
  select role, coalesce(full_name, email, '') into caller_role, caller_name
  from public.profiles where id = (select auth.uid());
  if caller_role = 'agent' then
    if tg_op = 'UPDATE' then
      new.assigned_to := old.assigned_to;
      new.created_by := old.created_by;
      -- Only the nested Business Case trigger may write calculated CRM fields.
      -- A direct agent CRM update (depth 1) cannot grant itself this exception.
      if pg_trigger_depth() > 1 then
        select * into authoritative_case from public.business_cases b
        where b.crm_opportunity_id = new.id and b.sync_source = 'intelligence'
          and new.additional_data->>'businessCaseRecordId' = b.id::text
          and new.additional_data#>>'{businessCaseSync,sync_source}' = 'intelligence'
          and new.additional_data#>>'{businessCaseSync,sync_version}' = b.sync_version::text
          and new.additional_data->'businessCase' = coalesce(b.result_summary,'{}'::jsonb);
        intelligence_writeback := found;
      end if;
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
    if intelligence_writeback then
      foreach synced_key in array array['businessCase','businessCaseSync','businessCaseRecordId','businessCaseId','opportunityId','npv','energySaving','partnerCommercial','gate','lamps'] loop
        if new.additional_data ? synced_key then
          safe_payload := jsonb_set(safe_payload, array[synced_key], new.additional_data->synced_key, true);
        end if;
      end loop;
    end if;
    new.additional_data := case when tg_op = 'UPDATE' then coalesce(old.additional_data, '{}'::jsonb) || safe_payload else safe_payload end;
    new.recommendation := case when tg_op = 'UPDATE' then old.recommendation else null end;
    new.tcv_eur := case when intelligence_writeback then new.tcv_eur when tg_op = 'UPDATE' then old.tcv_eur else 0 end;
    new.weighted_tcv_eur := case when intelligence_writeback then new.weighted_tcv_eur when tg_op = 'UPDATE' then old.weighted_tcv_eur else 0 end;
    new.offer_capex_eur := case when intelligence_writeback then new.offer_capex_eur when tg_op = 'UPDATE' then old.offer_capex_eur else 0 end;
    new.annual_opex_eur := case when intelligence_writeback then new.annual_opex_eur when tg_op = 'UPDATE' then old.annual_opex_eur else 0 end;
  end if;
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
  intelligence_lamps numeric;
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

  -- Complete the authoritative writeback inside the Business Case trigger.
  -- The subsequent RPC update is then idempotent and cannot bump the version.
  if new.sync_source = 'intelligence' then
    select coalesce(sum(nullif(g->>'quantity','')::numeric), 0)
      into intelligence_lamps
    from jsonb_array_elements(coalesce(new.intelligence_data->'groups','[]'::jsonb)) g;
    project_data := jsonb_strip_nulls(project_data || jsonb_build_object(
      'opportunityId', new.crm_opportunity_id,
      'businessCaseRecordId', new.id,
      'businessCaseId', new.business_case_code,
      'lamps', case when intelligence_lamps > 0 then intelligence_lamps else null end,
      'gate', coalesce(new.result_summary->>'goStatus', project_data->>'gate')
    ));
    -- Preserve exact snapshot parity (including explicit null-valued metrics).
    project_data := jsonb_set(project_data, '{businessCase}', coalesce(new.result_summary,'{}'::jsonb), true);
  end if;
  update public.projects
  set additional_data = project_data,
      tcv_eur = case when new.sync_source = 'intelligence' then coalesce((new.result_summary->>'tcv')::numeric, tcv_eur) else tcv_eur end,
      weighted_tcv_eur = case when new.sync_source = 'intelligence' then coalesce((new.result_summary->>'tcv')::numeric, tcv_eur) * (case when lower(stage) = 'won' then 1 else least(100,greatest(0,coalesce(probability,0))) / 100 end) else weighted_tcv_eur end,
      offer_capex_eur = case when new.sync_source = 'intelligence' then coalesce((new.result_summary->>'capex')::numeric, offer_capex_eur) else offer_capex_eur end,
      annual_opex_eur = case when new.sync_source = 'intelligence' then coalesce((new.result_summary->>'annualOpex')::numeric, annual_opex_eur) else annual_opex_eur end,
      co2_tons = case when new.sync_source = 'intelligence' then coalesce((new.result_summary->>'co2ReductionTons')::numeric, co2_tons) else co2_tons end,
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
  -- Identity refreshed by the trusted Intelligence writeback is part of the
  -- same version, not an independent CRM edit. Avoid a feedback version bump.
  if pg_trigger_depth() > 1 and new.additional_data#>>'{businessCaseSync,sync_source}' = 'intelligence' then
    update public.business_cases b set
      crm_fields = next_identity, customer_id = coalesce(nullif(new.additional_data->>'customerId',''),b.customer_id),
      assigned_to = new.assigned_to, crm_last_synced_at = now(), updated_at = now()
    where b.crm_opportunity_id = new.id and b.sync_source = 'intelligence'
      and new.additional_data->>'businessCaseRecordId' = b.id::text
      and new.additional_data#>>'{businessCaseSync,sync_version}' = b.sync_version::text
      and new.additional_data->'businessCase' = coalesce(b.result_summary,'{}'::jsonb);
    if found then return new; end if;
  end if;
  update public.business_cases set
    crm_fields = next_identity, customer_id = coalesce(nullif(new.additional_data->>'customerId',''),customer_id),
    assigned_to = new.assigned_to, sync_source = 'crm', sync_version = sync_version + 1,
    last_synced_at = now(), crm_last_synced_at = now(), updated_at = now()
  where crm_opportunity_id = new.id and crm_fields is distinct from next_identity;
  return new;
end;
$function$;
