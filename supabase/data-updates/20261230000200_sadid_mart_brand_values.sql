-- Sadid Mart only. Run it in the Supabase SQL editor of the Sadid Mart database, after the check file
-- 20261230000100_check_sadid_mart_brand.sql, and BEFORE the website with neutral built-in defaults goes live.
--
-- Why: until now the website filled any value missing from the `brand` setting (phone, email, address, search wording,
-- footer category, logo picture) from defaults written into its code. The code defaults are becoming neutral so every
-- store can have its own details, so this writes Sadid Mart's own values into its setting. Values the shop has already
-- saved are kept exactly as they are; only missing ones are filled in. It also lists the three categories the owner
-- asked to keep off the home page (they used to be listed in the code).
--
-- Changes one row, `settings.brand`. No customer, order, product, stock or staff row is read or changed.
-- Safe to run twice: the second run changes nothing. The old website keeps working with the new row.
-- To undo: put back the value that the check file showed before (update public.settings set value = <that value> where key = 'brand').
do $$
declare
  v_old jsonb;
  v_new jsonb;
begin
  select value into v_old from public.settings where key = 'brand' for update;
  if v_old is null then
    raise exception 'The brand setting does not exist on this database. Nothing was changed.';
  end if;

  v_new :=
    jsonb_build_object(
      'name', 'Sadid Mart',
      'legalName', 'Sadid Mart',
      'tagline', 'Shop Smart, Live Better.',
      'orderNumberPrefix', 'SM',
      'footerHiddenCategories', jsonb_build_array('health-personal-care'),
      'hiddenCategories', jsonb_build_array('baby-bibs', 'camphor-balls', 'file-organizers')
    )
    || v_old
    || jsonb_build_object(
      'contact',
        jsonb_build_object(
          'phone', '+8801346792773',
          'whatsapp', '',
          'email', 'sadidmartbd@gmail.com',
          'address', 'Konapara, Demra, Dhaka',
          'hours', 'Every day, 10 AM to 10 PM'
        ) || coalesce(v_old -> 'contact', '{}'::jsonb),
      'seo',
        jsonb_build_object(
          'titleTemplate', '%s | Sadid Mart',
          'defaultTitle', 'Sadid Mart: shop online in Bangladesh',
          'defaultDescription',
            'Shop electronics, fashion, home and lifestyle products with cash on delivery and fast delivery across Bangladesh.'
        ) || coalesce(v_old -> 'seo', '{}'::jsonb),
      'logo',
        jsonb_build_object('alt', 'Sadid Mart') || coalesce(v_old -> 'logo', '{}'::jsonb)
        -- The old website showed this picture whenever no logo picture was saved (also when the saved value was empty).
        || jsonb_build_object(
          'markUrl',
          coalesce(nullif(v_old #>> '{logo,markUrl}', ''), '/brand/sadid-mart-mark.png'),
          -- Same for the browser tab icon: the old website fell back to the files /icon.png and /apple-icon.png.
          'iconUrl',
          coalesce(nullif(v_old #>> '{logo,iconUrl}', ''), '/icon.png')
        )
    );

  if v_new is distinct from v_old then
    update public.settings set value = v_new where key = 'brand';
  end if;
end $$;

select jsonb_pretty(value) as brand_after, updated_at from public.settings where key = 'brand';
