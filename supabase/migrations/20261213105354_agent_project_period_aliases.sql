-- Allow derived period aliases to follow the canonical editable project terms.
-- Keep all other admin-controlled assumptions protected; no customer data changes.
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

  -- Derived fields must match the canonical project periods when changed.
  if after_assumptions ? 'financingYears' and
     after_assumptions->'financingYears' is distinct from before_assumptions->'financingYears' and
     after_assumptions->'financingYears' is distinct from after_assumptions->'financingPeriod' then
    raise exception 'Invalid financing period alias';
  end if;
  if after_assumptions ? 'contractYears' and
     after_assumptions->'contractYears' is distinct from before_assumptions->'contractYears' and
     after_assumptions->'contractYears' is distinct from after_assumptions->'serviceAgreementPeriod' then
    raise exception 'Invalid contract period alias';
  end if;
  if after_assumptions ? 'analysisPeriod' and
     after_assumptions->'analysisPeriod' is distinct from before_assumptions->'analysisPeriod' and
     after_assumptions->'analysisPeriod' is distinct from after_assumptions->'serviceAgreementPeriod' then
    raise exception 'Invalid analysis period';
  end if;
  for protected_key in select jsonb_object_keys(official)
  loop
    if protected_key in ('energyPrice', 'operatingHours', 'dealType',
      'financingPeriod', 'serviceAgreementPeriod', 'powerAidServicePeriod',
      'financingYears', 'contractYears', 'analysisPeriod') then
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
