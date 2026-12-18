-- Explicit editor changes only. No automatic backfill, financial writes or policy changes.
create or replace function public.update_business_case_identity(case_id uuid, edits jsonb, expected_identity jsonb)
returns jsonb language plpgsql security definer set search_path=public as $$
declare
  actor uuid := auth.uid();
  actor_role text;
  b public.business_cases%rowtype;
  p public.projects%rowtype;
  current_identity jsonb;
  updated_identity jsonb;
  field text;
  desired text;
  extra jsonb;
begin
  if actor is null then raise exception 'Authentication required'; end if;
  select role into actor_role from public.profiles where id=actor;
  if actor_role is null or actor_role not in ('admin','vimalux','sales_manager','agent') then raise exception 'CRM role is not authorized'; end if;
  if edits is null or jsonb_typeof(edits)<>'object' or expected_identity is null or jsonb_typeof(expected_identity)<>'object' then raise exception 'Identity edits and baseline required'; end if;
  select * into b from public.business_cases where id=case_id for update;
  if not found or b.crm_opportunity_id is null then raise exception 'Linked Business Case required'; end if;
  if actor_role='agent' and not coalesce(public.can_edit_crm_project(b.crm_opportunity_id),false) then raise exception 'Project is not assigned or shared for editing'; end if;
  select * into p from public.projects where id=b.crm_opportunity_id for update;
  if not found then raise exception 'CRM project not found'; end if;
  if p.archived_at is not null or lower(p.stage)='archived' then raise exception 'Archived project is read only'; end if;
  current_identity:=jsonb_build_object('customerName',coalesce(p.customer_name,''),'projectName',coalesce(p.project_name,''),'province',coalesce(p.additional_data->>'province',''),'region',coalesce(p.additional_data->>'region',''),'country',coalesce(p.additional_data->>'country',''));
  updated_identity:=current_identity;
  for field in select jsonb_object_keys(edits) loop
    if field not in ('customerName','projectName','province','region','country') then raise exception 'Unsupported identity field'; end if;
    if jsonb_typeof(edits->field)<>'string' then raise exception 'Identity field must be text'; end if;
    desired:=trim(edits->>field);
    if field in ('customerName','projectName') and desired='' then raise exception 'Customer and project names are required'; end if;
    if not (expected_identity ? field) then raise exception 'Identity baseline missing'; end if;
    if coalesce(current_identity->>field,'')<>coalesce(expected_identity->>field,'') and coalesce(current_identity->>field,'')<>desired then
      raise exception 'Project identity changed in CRM. Reload before editing names or location.';
    end if;
    updated_identity:=jsonb_set(updated_identity,array[field],to_jsonb(desired));
  end loop;
  if updated_identity is distinct from current_identity or (edits ? 'customerName' and p.municipality is distinct from updated_identity->>'customerName') then
    extra:=coalesce(p.additional_data,'{}'::jsonb);
    if edits ? 'customerName' then extra:=extra||jsonb_build_object('customer',updated_identity->>'customerName'); end if;
    if edits ? 'projectName' then extra:=extra||jsonb_build_object('project',updated_identity->>'projectName'); end if;
    foreach field in array array['province','region','country'] loop
      if edits ? field then extra:=jsonb_set(extra,array[field],updated_identity->field); end if;
    end loop;
    update public.projects set
      customer_name=updated_identity->>'customerName',
      municipality=case when edits ? 'customerName' then updated_identity->>'customerName' else municipality end,
      project_name=updated_identity->>'projectName',additional_data=extra,updated_at=now()
    where id=p.id;
  end if;
  return updated_identity;
end;
$$;
revoke all on function public.update_business_case_identity(uuid,jsonb,jsonb) from public,anon;
grant execute on function public.update_business_case_identity(uuid,jsonb,jsonb) to authenticated;
