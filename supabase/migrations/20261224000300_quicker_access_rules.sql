-- Asks "may this person see this?" once per query instead of once per row.
--
-- The access rules call functions such as has_permission('orders.read'). Written like that, PostgreSQL calls the
-- function again for every row it looks at. In a practice shop with 50,000 orders one count took up to 2.9 seconds.
-- Written as (select has_permission('orders.read')) it is called once and the answer is reused.
--
-- Who may see or change what stays exactly the same: this only wraps those calls. After each change the rule is read
-- back, and if anything besides the wrapping differs, the whole migration stops and nothing is changed.
-- It can run again safely. No data changes.
-- To undo: run this file with "wrap" set to false. An older version of the app works with both forms.
do $$
declare
  wrap constant boolean := true;
  -- Calls that give the same answer for every row, because no column is used inside the brackets.
  call constant text :=
    '((?:public\.)?has_permission\(''[a-z_.]+''::text\)|(?:public\.)?(?:is_staff|staff_role_rank|my_customer_id)\(\)|auth\.uid\(\))';
  wrapped constant text := '\( ?SELECT ' || call || '(?: AS [a-z_]+)?\)';
  p record;
  new_using text;
  new_check text;
  now_using text;
  now_check text;
  changed int := 0;
begin
  -- Never make shoppers wait: if a table stays busy for 5 seconds, stop, change nothing, and try again later.
  perform set_config('lock_timeout', '5s', true);

  for p in select tablename, policyname, qual, with_check from pg_policies where schemaname = 'public' order by 1, 2 loop
    -- Nothing to do: every call is wrapped already (or, when undoing, none is).
    continue when wrap and regexp_replace(concat(p.qual, ' ', p.with_check), wrapped, '', 'g') !~ call;
    continue when not wrap and concat(p.qual, ' ', p.with_check) !~ wrapped;
    -- Take the wrapping off everywhere first, so nothing gets wrapped twice.
    new_using := regexp_replace(p.qual, wrapped, '\1', 'g');
    new_check := regexp_replace(p.with_check, wrapped, '\1', 'g');
    if wrap then
      new_using := regexp_replace(new_using, call, '(select \1)', 'g');
      new_check := regexp_replace(new_check, call, '(select \1)', 'g');
    end if;

    execute format('alter policy %I on public.%I', p.policyname, p.tablename)
         || coalesce(' using (' || new_using || ')', '')
         || coalesce(' with check (' || new_check || ')', '');

    select qual, with_check into now_using, now_check
      from pg_policies where schemaname = 'public' and tablename = p.tablename and policyname = p.policyname;
    if regexp_replace(now_using, wrapped, '\1', 'g') is distinct from regexp_replace(p.qual, wrapped, '\1', 'g')
       or regexp_replace(now_check, wrapped, '\1', 'g') is distinct from regexp_replace(p.with_check, wrapped, '\1', 'g') then
      raise exception 'The rule "%" on % would change its meaning. Nothing was changed.', p.policyname, p.tablename;
    end if;
    changed := changed + 1;
  end loop;
  raise notice 'access rules rewritten: %', changed;
end $$;
