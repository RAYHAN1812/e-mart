-- Supabase's performance advisor (auth_rls_initplan): policies that call auth.uid() directly re-run it for
-- every row. Wrapping it as (select auth.uid()) makes Postgres evaluate it once per query. The rules are
-- unchanged: each policy keeps its table, command, roles and meaning, and only that call is wrapped.
-- Safe to run twice: policies that already use the wrapped form are skipped.
do $$
declare
  p record;
  q text;
  c text;
  stmt text;
begin
  for p in
    select schemaname, tablename, policyname, qual, with_check
    from pg_policies
    where schemaname = 'public'
      and (coalesce(qual, '') || ' ' || coalesce(with_check, '')) ~ 'auth\.uid\(\)'
      and (coalesce(qual, '') || ' ' || coalesce(with_check, '')) !~* 'select auth\.uid\(\)'
  loop
    stmt := format('alter policy %I on %I.%I', p.policyname, p.schemaname, p.tablename);
    if p.qual is not null then
      q := replace(p.qual, 'auth.uid()', '(select auth.uid())');
      stmt := stmt || ' using (' || q || ')';
    end if;
    if p.with_check is not null then
      c := replace(p.with_check, 'auth.uid()', '(select auth.uid())');
      stmt := stmt || ' with check (' || c || ')';
    end if;
    execute stmt;
  end loop;
end $$;
