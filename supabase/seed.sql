-- Required configuration for every environment. Safe to re-run.
-- Delivery fees, thresholds and estimates below are starting values: confirm or change them in Admin > Settings > Delivery.

insert into public.permissions (key, description) values
  ('products.read', 'View products, categories and brands'),
  ('products.write', 'Create, edit, archive and delete products'),
  ('inventory.read', 'View stock, suppliers and purchase orders'),
  ('inventory.write', 'Adjust stock, manage suppliers and purchase orders'),
  ('orders.read', 'View orders, payments and shipments'),
  ('orders.write', 'Confirm orders, change status, book couriers'),
  ('orders.refund', 'Request and process refunds'),
  ('customers.read', 'View customer profiles and history'),
  ('customers.write', 'Edit customers and add notes'),
  ('marketing.read', 'View campaigns, coupons and marketing reports'),
  ('marketing.write', 'Manage campaigns, coupons and flash sales'),
  ('content.write', 'Edit banners, pages, navigation and homepage'),
  ('reviews.moderate', 'Approve, reject and reply to reviews'),
  ('reports.read', 'View sales and business reports'),
  ('settings.read', 'View store settings'),
  ('settings.write', 'Change store settings, delivery charges and templates'),
  ('staff.manage', 'Invite staff and assign roles'),
  ('audit.read', 'View the audit log')
on conflict (key) do update set description = excluded.description;

insert into public.roles (key, name, description, rank) values
  ('super_admin', 'Super Admin', 'Full access, including other administrators', 100),
  ('administrator', 'Administrator', 'Runs the store; manages staff below administrator', 90),
  ('order_manager', 'Order Manager', 'Orders, delivery, refunds and customers', 50),
  ('product_manager', 'Product Manager', 'Catalog, stock and reviews', 50),
  ('marketing_manager', 'Marketing Manager', 'Campaigns, coupons, content and reviews', 50),
  ('support_agent', 'Customer Support Agent', 'Looks up orders and customers, adds notes', 30)
on conflict (key) do update set name = excluded.name, description = excluded.description, rank = excluded.rank;

with grants(role_key, perms) as (values
  ('super_admin', (select array_agg(key) from public.permissions)),
  ('administrator', (select array_agg(key) from public.permissions)),
  ('order_manager', array['products.read', 'inventory.read', 'orders.read', 'orders.write', 'orders.refund', 'customers.read', 'customers.write', 'reports.read']),
  ('product_manager', array['products.read', 'products.write', 'inventory.read', 'inventory.write', 'reviews.moderate', 'reports.read']),
  ('marketing_manager', array['products.read', 'marketing.read', 'marketing.write', 'content.write', 'customers.read', 'reviews.moderate', 'reports.read']),
  ('support_agent', array['products.read', 'orders.read', 'customers.read', 'customers.write'])
)
insert into public.role_permissions (role_id, permission_key)
select r.id, unnest(g.perms) from grants g join public.roles r on r.key = g.role_key
on conflict do nothing;

insert into public.delivery_zones (code, name, base_fee, free_shipping_threshold, min_days, max_days, is_default, position) values
  ('dhaka_city', 'ঢাকা সিটির ভেতরে', 7000, 150000, 1, 2, false, 1),
  ('dhaka_suburbs', 'ঢাকার আশপাশ', 10000, null, 2, 3, false, 2),
  ('outside_dhaka', 'ঢাকার বাইরে', 13000, null, 3, 5, true, 3)
on conflict (code) do nothing;

insert into public.delivery_areas (division, district, area, zone_id)
select 'Dhaka', 'Dhaka', '', id from public.delivery_zones where code = 'dhaka_city'
union all select 'Dhaka', 'Dhaka', a, (select id from public.delivery_zones where code = 'dhaka_suburbs')
  from unnest(array['savar', 'keraniganj', 'dhamrai', 'nawabganj', 'dohar']) a
union all select 'Dhaka', d, '', (select id from public.delivery_zones where code = 'dhaka_suburbs')
  from unnest(array['Gazipur', 'Narayanganj']) d
on conflict (district, area) do nothing;

insert into public.settings (key, value, is_public) values
  ('brand', '{"name":"Sadid Mart","orderNumberPrefix":"SM"}', true),
  ('checkout.tax', '{"rate_bps":0,"inclusive":true}', true),
  ('checkout.payment_methods', '{"cod":true,"sslcommerz":false,"bkash":false,"nagad":false,"rocket":false}', true),
  ('checkout.rules', '{"min_order_total":0,"max_cod_total":5000000,"allow_guest_checkout":true}', true),
  ('notifications.staff', '{"new_order_emails":[],"low_stock_emails":[],"daily_report_emails":[]}', false)
on conflict (key) do nothing;

insert into public.notification_templates (key, channel, audience, subject, body) values
  ('order.placed.sms', 'sms', 'customer', null, '{{brand}}: আপনার অর্ডার {{number}} পেয়েছি। মোট {{total}}। ট্র্যাক করুন: {{tracking_url}}'),
  ('order.placed.email', 'email', 'customer', 'অর্ডার {{number}} পেয়েছি', 'ধন্যবাদ {{name}}, আপনার অর্ডার {{number}} আমরা পেয়েছি।'),
  ('order.status.sms', 'sms', 'customer', null, '{{brand}}: অর্ডার {{number}} এখন {{status}}।'),
  ('order.shipped.sms', 'sms', 'customer', null, '{{brand}}: অর্ডার {{number}} {{courier}}-এ পাঠানো হয়েছে। ট্র্যাকিং: {{tracking_code}}'),
  ('order.delivered.feedback.sms', 'sms', 'customer', null, '{{brand}}: অর্ডার {{number}} কেমন লাগল? রিভিউ দিন: {{review_url}}'),
  ('cart.abandoned.email', 'email', 'customer', 'আপনার কার্টে পণ্য রয়ে গেছে', 'আপনার কার্ট সংরক্ষিত আছে: {{cart_url}}'),
  ('staff.order.new.email', 'email', 'staff', 'নতুন অর্ডার {{number}}', 'নতুন অর্ডার {{number}}, মোট {{total}}।'),
  ('staff.stock.low.email', 'email', 'staff', 'স্টক কম: {{count}}টি পণ্য', 'এই পণ্যগুলোর স্টক সীমার নিচে নেমেছে: {{items}}'),
  ('staff.report.daily.email', 'email', 'staff', 'দৈনিক বিক্রির রিপোর্ট {{date}}', '{{report}}'),
  ('staff.report.weekly.email', 'email', 'staff', 'সাপ্তাহিক রিপোর্ট {{week}}', '{{report}}'),
  ('staff.coupon.expiring.email', 'email', 'staff', 'শিগগির মেয়াদ শেষ হবে এমন কুপন', '{{coupons}}')
on conflict (key) do nothing;

insert into public.homepage_sections (kind, title, position) values
  ('hero', null, 1), ('categories', 'ক্যাটাগরি', 2), ('flash_sale', 'ফ্ল্যাশ সেল', 3),
  ('featured', 'বাছাই করা পণ্য', 4), ('best_sellers', 'বেস্ট সেলার', 5), ('new_arrivals', 'নতুন এসেছে', 6),
  ('trending', 'এখন জনপ্রিয়', 7), ('promo', null, 8), ('recommended', 'আপনার জন্য', 9),
  ('testimonials', 'গ্রাহকদের মতামত', 10), ('trust', null, 11), ('newsletter', null, 12)
on conflict do nothing;

insert into public.pages (slug, kind, title, is_published) values
  ('about', 'static', 'আমাদের সম্পর্কে', false), ('contact', 'static', 'যোগাযোগ', false), ('faq', 'static', 'সাধারণ জিজ্ঞাসা', false),
  ('shipping-policy', 'policy', 'ডেলিভারি নীতি', false), ('return-refund-policy', 'policy', 'রিটার্ন ও রিফান্ড নীতি', false),
  ('privacy-policy', 'policy', 'গোপনীয়তা নীতি', false), ('terms', 'policy', 'শর্তাবলি', false)
on conflict (slug) do nothing;
