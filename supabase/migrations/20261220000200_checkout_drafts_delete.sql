-- Staff with orders.write may permanently delete an incomplete order (a checkout draft). Orders are untouched.
drop policy if exists "staff delete drafts" on public.checkout_drafts;
create policy "staff delete drafts" on public.checkout_drafts for delete using (public.has_permission('orders.write'));
