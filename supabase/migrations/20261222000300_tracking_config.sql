-- Google Tag Manager settings, editable from Admin → Settings. Public on purpose: a GTM container id is printed in
-- every page's source. Additive; the empty value means "use the deployment's NEXT_PUBLIC_GTM_ID, if any".
insert into public.settings (key, value, is_public)
values ('tracking.config', '{}'::jsonb, true)
on conflict (key) do nothing;
