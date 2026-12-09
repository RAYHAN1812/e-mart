-- Storage buckets and policies. Skipped automatically where the storage schema does not exist (local tests).
do $outer$ begin
  if not exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    raise notice 'storage schema missing, skipping bucket setup';
    return;
  end if;

  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
    ('product-media', 'product-media', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/avif']),
    ('site-media', 'site-media', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/svg+xml']),
    ('review-media', 'review-media', true, 3145728, array['image/jpeg', 'image/png', 'image/webp']),
    ('invoices', 'invoices', false, 2097152, array['application/pdf']),
    ('imports', 'imports', false, 10485760, array['text/csv', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'])
  on conflict (id) do nothing;

  execute $p$create policy "staff upload product media" on storage.objects for insert to authenticated
    with check (bucket_id = 'product-media' and public.has_permission('products.write'))$p$;
  execute $p$create policy "staff change product media" on storage.objects for update to authenticated
    using (bucket_id = 'product-media' and public.has_permission('products.write'))$p$;
  execute $p$create policy "staff delete product media" on storage.objects for delete to authenticated
    using (bucket_id = 'product-media' and public.has_permission('products.write'))$p$;
  execute $p$create policy "staff manage site media" on storage.objects for all to authenticated
    using (bucket_id = 'site-media' and public.has_permission('content.write'))
    with check (bucket_id = 'site-media' and public.has_permission('content.write'))$p$;
  -- Customers upload review photos only into a folder named after their user id.
  execute $p$create policy "customers upload review media" on storage.objects for insert to authenticated
    with check (bucket_id = 'review-media' and (storage.foldername(name))[1] = auth.uid()::text)$p$;
  execute $p$create policy "staff read invoices" on storage.objects for select to authenticated
    using (bucket_id = 'invoices' and public.has_permission('orders.read'))$p$;
  execute $p$create policy "staff manage imports" on storage.objects for all to authenticated
    using (bucket_id = 'imports' and public.has_permission('products.write'))
    with check (bucket_id = 'imports' and public.has_permission('products.write'))$p$;
end $outer$;
