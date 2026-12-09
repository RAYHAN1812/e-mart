-- Row Level Security. Every table in public has RLS on; access is granted only by the policies below.
-- Shoppers see published catalog data and their own records. Staff access follows role permissions.
-- Writes that must stay consistent (orders, stock, payments) go through SECURITY DEFINER functions.

do $$ declare t record; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t.tablename);
  end loop;
end $$;

-- Helper for "the signed-in user's customer record".
create or replace function public.my_customer_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.customers where user_id = auth.uid()
$$;

-- ---------------------------------------------------------------------------
-- Identity and access
-- ---------------------------------------------------------------------------
create policy "own profile" on public.profiles for select using (id = auth.uid() or public.has_permission('customers.read'));
create policy "update own profile" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());

create policy "staff read roles" on public.roles for select using (public.is_staff());
create policy "staff read permissions" on public.permissions for select using (public.is_staff());
create policy "staff read role permissions" on public.role_permissions for select using (public.is_staff());
create policy "manage role permissions" on public.role_permissions for all
  using (public.staff_role_rank() = 100) with check (public.staff_role_rank() = 100);

create policy "read own staff row or manage" on public.staff_members for select
  using (user_id = auth.uid() or public.has_permission('staff.manage'));
-- Staff managers can only grant or edit roles ranked below their own (super admins can do anything).
create policy "manage lower staff" on public.staff_members for all
  using (public.has_permission('staff.manage') and user_id <> auth.uid() and (
    public.staff_role_rank() = 100 or (select r.rank from public.roles r where r.id = role_id) < public.staff_role_rank()))
  with check (public.has_permission('staff.manage') and user_id <> auth.uid() and (
    public.staff_role_rank() = 100 or (select r.rank from public.roles r where r.id = role_id) < public.staff_role_rank()));

create policy "public settings" on public.settings for select using (is_public or public.has_permission('settings.read'));
create policy "write settings" on public.settings for all
  using (public.has_permission('settings.write')) with check (public.has_permission('settings.write'));

create policy "read audit log" on public.audit_logs for select using (public.has_permission('audit.read'));

-- ---------------------------------------------------------------------------
-- Catalog (public read of published items, staff write)
-- ---------------------------------------------------------------------------
create policy "read categories" on public.categories for select using (is_active or public.has_permission('products.read'));
create policy "write categories" on public.categories for all using (public.has_permission('products.write')) with check (public.has_permission('products.write'));
create policy "read brands" on public.brands for select using (is_active or public.has_permission('products.read'));
create policy "write brands" on public.brands for all using (public.has_permission('products.write')) with check (public.has_permission('products.write'));
create policy "read products" on public.products for select using (status = 'active' or public.has_permission('products.read'));
create policy "write products" on public.products for all using (public.has_permission('products.write')) with check (public.has_permission('products.write'));

create or replace function public.product_is_public(p_product_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.products where id = p_product_id and status = 'active')
$$;

create policy "read variants" on public.product_variants for select
  using ((is_active and public.product_is_public(product_id)) or public.has_permission('products.read'));
create policy "write variants" on public.product_variants for all using (public.has_permission('products.write')) with check (public.has_permission('products.write'));

do $$ declare t text; begin
  foreach t in array array['product_images', 'product_videos', 'product_specs', 'product_relations'] loop
    execute format('create policy "read %1$s" on public.%1$I for select using (public.product_is_public(product_id) or public.has_permission(''products.read''))', t);
    execute format('create policy "write %1$s" on public.%1$I for all using (public.has_permission(''products.write'')) with check (public.has_permission(''products.write''))', t);
  end loop;
end $$;

-- Stock levels are public (shown as availability); only thresholds and tracking can be edited directly.
create policy "read stock" on public.inventory_levels for select using (true);
create policy "edit stock settings" on public.inventory_levels for update using (public.has_permission('inventory.write')) with check (public.has_permission('inventory.write'));
create policy "read stock history" on public.stock_movements for select using (public.has_permission('inventory.read'));

do $$ declare t text; begin
  foreach t in array array['suppliers', 'purchase_orders', 'purchase_order_items'] loop
    execute format('create policy "read %1$s" on public.%1$I for select using (public.has_permission(''inventory.read''))', t);
    execute format('create policy "write %1$s" on public.%1$I for all using (public.has_permission(''inventory.write'')) with check (public.has_permission(''inventory.write''))', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Customers, carts, wishlists
-- ---------------------------------------------------------------------------
create policy "read customers" on public.customers for select using (user_id = auth.uid() or public.has_permission('customers.read'));
create policy "update customers" on public.customers for update using (public.has_permission('customers.write')) with check (public.has_permission('customers.write'));
create policy "customer notes" on public.customer_notes for all using (public.has_permission('customers.read')) with check (public.has_permission('customers.write'));
create policy "segments read" on public.customer_segments for select using (public.has_permission('customers.read'));
create policy "segments write" on public.customer_segments for all using (public.has_permission('marketing.write')) with check (public.has_permission('marketing.write'));

create policy "own addresses" on public.addresses for all
  using (customer_id = public.my_customer_id() or public.has_permission('customers.read'))
  with check (customer_id = public.my_customer_id() or public.has_permission('customers.write'));

create policy "own cart" on public.carts for all using (user_id = auth.uid()) with check (user_id = auth.uid() and status = 'active');
create policy "staff read carts" on public.carts for select using (public.has_permission('marketing.read'));
create policy "own cart items" on public.cart_items for all
  using (exists (select 1 from public.carts c where c.id = cart_id and c.user_id = auth.uid()))
  with check (exists (select 1 from public.carts c where c.id = cart_id and c.user_id = auth.uid() and c.status = 'active'));
create policy "own wishlist" on public.wishlists for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own recently viewed" on public.recently_viewed for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Delivery and promotions
-- ---------------------------------------------------------------------------
create policy "read zones" on public.delivery_zones for select using (is_active or public.has_permission('settings.read'));
create policy "write zones" on public.delivery_zones for all using (public.has_permission('settings.write')) with check (public.has_permission('settings.write'));
create policy "read areas" on public.delivery_areas for select using (true);
create policy "write areas" on public.delivery_areas for all using (public.has_permission('settings.write')) with check (public.has_permission('settings.write'));

create policy "read flash sales" on public.flash_sales for select using (is_active or public.has_permission('marketing.read'));
create policy "write flash sales" on public.flash_sales for all using (public.has_permission('marketing.write')) with check (public.has_permission('marketing.write'));
create policy "read flash items" on public.flash_sale_items for select using (true);
create policy "write flash items" on public.flash_sale_items for all using (public.has_permission('marketing.write')) with check (public.has_permission('marketing.write'));
create policy "read coupons" on public.coupons for select using (public.has_permission('marketing.read'));
create policy "write coupons" on public.coupons for all using (public.has_permission('marketing.write')) with check (public.has_permission('marketing.write'));
create policy "read redemptions" on public.coupon_redemptions for select using (public.has_permission('marketing.read') or public.has_permission('orders.read'));

-- ---------------------------------------------------------------------------
-- Orders, payments, shipments (no direct inserts; staff edits go through functions)
-- ---------------------------------------------------------------------------
create or replace function public.can_read_order(p_order_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.has_permission('orders.read') or exists (
    select 1 from public.orders o where o.id = p_order_id and o.user_id = auth.uid() and auth.uid() is not null)
$$;

create policy "read orders" on public.orders for select using ((user_id = auth.uid() and auth.uid() is not null) or public.has_permission('orders.read'));
create policy "read order items" on public.order_items for select using (public.can_read_order(order_id));
create policy "read order history" on public.order_status_history for select using (public.can_read_order(order_id));
create policy "internal notes" on public.order_notes for select using (public.has_permission('orders.read'));
create policy "add internal notes" on public.order_notes for insert with check (public.has_permission('orders.read') and author_id = auth.uid());

create policy "read payments" on public.payments for select using (public.can_read_order(order_id));
create policy "read payment events" on public.payment_events for select using (public.has_permission('orders.refund'));
create policy "read refunds" on public.refunds for select using (public.can_read_order(order_id));
create policy "request refunds" on public.refunds for insert with check (public.has_permission('orders.refund') and requested_by = auth.uid() and status = 'requested');

create policy "read shipments" on public.shipments for select using (public.can_read_order(order_id));
create policy "write shipments" on public.shipments for all using (public.has_permission('orders.write')) with check (public.has_permission('orders.write'));
create policy "read shipment events" on public.shipment_events for select
  using (exists (select 1 from public.shipments s where s.id = shipment_id and public.can_read_order(s.order_id)));

-- ---------------------------------------------------------------------------
-- Content, reviews, marketing, notifications
-- ---------------------------------------------------------------------------
create policy "read banners" on public.banners for select
  using ((is_active and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now())) or public.has_permission('content.write'));
create policy "write banners" on public.banners for all using (public.has_permission('content.write')) with check (public.has_permission('content.write'));
create policy "read pages" on public.pages for select using (is_published or public.has_permission('content.write'));
create policy "write pages" on public.pages for all using (public.has_permission('content.write')) with check (public.has_permission('content.write'));
create policy "read navigation" on public.navigation_items for select using (is_active or public.has_permission('content.write'));
create policy "write navigation" on public.navigation_items for all using (public.has_permission('content.write')) with check (public.has_permission('content.write'));
create policy "read sections" on public.homepage_sections for select using (is_active or public.has_permission('content.write'));
create policy "write sections" on public.homepage_sections for all using (public.has_permission('content.write')) with check (public.has_permission('content.write'));
create policy "read testimonials" on public.testimonials for select using (is_published or public.has_permission('content.write'));
create policy "write testimonials" on public.testimonials for all using (public.has_permission('content.write')) with check (public.has_permission('content.write'));

create policy "read reviews" on public.reviews for select using (status = 'approved' or user_id = auth.uid() or public.has_permission('reviews.moderate'));
create policy "write own review" on public.reviews for insert with check (user_id = auth.uid() and auth.uid() is not null);
create policy "delete own review" on public.reviews for delete using (user_id = auth.uid() or public.has_permission('reviews.moderate'));
create policy "moderate reviews" on public.reviews for update using (public.has_permission('reviews.moderate')) with check (public.has_permission('reviews.moderate'));
create policy "read review media" on public.review_media for select
  using (exists (select 1 from public.reviews r where r.id = review_id and (r.status = 'approved' or r.user_id = auth.uid() or public.has_permission('reviews.moderate'))));
create policy "add own review media" on public.review_media for insert
  with check (exists (select 1 from public.reviews r where r.id = review_id and r.user_id = auth.uid()));

create policy "read campaigns" on public.campaigns for select using (public.has_permission('marketing.read'));
create policy "write campaigns" on public.campaigns for all using (public.has_permission('marketing.write')) with check (public.has_permission('marketing.write'));
create policy "read utm" on public.utm_sessions for select using (public.has_permission('marketing.read'));
create policy "read tracking" on public.tracking_events for select using (public.has_permission('marketing.read'));
create policy "read subscribers" on public.newsletter_subscribers for select using (public.has_permission('marketing.read'));
create policy "read consents" on public.consents for select using (public.has_permission('customers.read') or customer_id = public.my_customer_id());

create policy "read templates" on public.notification_templates for select using (public.has_permission('settings.read'));
create policy "write templates" on public.notification_templates for all using (public.has_permission('settings.write')) with check (public.has_permission('settings.write'));
create policy "read notifications" on public.notifications for select using (public.has_permission('orders.read'));
create policy "read notification attempts" on public.notification_attempts for select using (public.has_permission('orders.read'));

-- Tables with no policies (order_counters, jobs) are reachable only by the service role.
revoke all on public.order_counters, public.jobs from anon, authenticated;
-- Audit log is append-only even for staff.
revoke insert, update, delete on public.audit_logs from anon, authenticated;
