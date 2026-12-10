-- Adds the Floral Camphor Balls product (Rose and Camellia, packs of 1, 2 and 3).
-- Only runs once: skipped when a product with this slug already exists. No photos yet:
-- upload your own in Admin > Products. Stock is not tracked until you set real numbers.
do $$
declare
  v_cat uuid;
  v_product uuid;
  v_variant uuid;
  r record;
begin
  if exists (select 1 from public.products where slug = 'floral-camphor-balls') then
    return;
  end if;

  select id into v_cat from public.categories
   where slug in ('home-living', 'home-and-living') or name in ('Home & Living', 'Home and Living')
   order by created_at limit 1;
  if v_cat is null then
    insert into public.categories (name, name_bn, slug, position, is_active)
    values ('Home & Living', 'হোম ও লিভিং', 'home-living', 0, true)
    returning id into v_cat;
  end if;

  insert into public.products (
    name, name_bn, slug, category_id, short_description, description, status,
    delivery_note, free_delivery_min_qty, seo_title, seo_description, published_at
  ) values (
    'Floral Camphor Balls',
    'ফ্লোরাল কর্পূর বল',
    'floral-camphor-balls',
    v_cat,
    'সুগন্ধি কর্পূর বল, প্রতি প্যাকেটে ৪৮ পিস। কাপড় ও আলমারি রাখে দুর্গন্ধ আর পোকামাকড় মুক্ত।',
    concat_ws(E'\n',
      'প্রতি প্যাকেটে ৪৮ পিস কর্পূর বল।',
      'দুইটি সুগন্ধে পাওয়া যায়: রোজ এবং ক্যামেলিয়া।',
      'কাপড়কে প্রায় ৬ মাস পর্যন্ত দুর্গন্ধ ও পোকামাকড় থেকে সুরক্ষা দেয়।',
      'কাপড়, আলমারি, ব্যাগ ও জুতার বাজে গন্ধ দূর করে।',
      'দীর্ঘক্ষণ থাকে সতেজ ফুলের ঘ্রাণ, ঘর ও কাপড় দুটোই থাকে ফ্রেশ।',
      'ড্রয়ারে রাখলে কাপড় ও অন্তর্বাসে গন্ধ জমে না।',
      'স্যুটকেস ও ব্যাগে রাখলে ভ্রমণের সময় কাপড় ও তোয়ালে থাকে গন্ধমুক্ত।',
      'গাড়িতে রাখলে প্রতিদিনের যাত্রায় পাবেন হালকা সতেজ ঘ্রাণ।',
      'শিশু ও পোষা প্রাণীর নাগালের বাইরে রাখুন, খাওয়া যাবে না।'
    ),
    'active',
    null,
    3,
    'Floral Camphor Balls, 48 pieces per pack',
    'Scented camphor balls in Rose and Camellia. Keeps clothes, cupboards, bags and shoes fresh and free from insects. Cash on delivery across Bangladesh.',
    now()
  ) returning id into v_product;

  for r in
    select * from (values
      (0, '1 Pack',  '1',  39000,  52000),
      (1, '2 Packs', '2',  67000,  89300),
      (2, '3 Packs', '3',  99000, 132000)
    ) as p(pos, pack, code, price, was)
  loop
    insert into public.product_variants (product_id, sku, title, options, price, compare_at_price, is_default, is_active, position)
    values (v_product, 'FCB-' || r.code || '-ROSE', r.pack || ' / Rose',
            jsonb_build_object('Pack', r.pack, 'Fragrance', 'Rose'), r.price, r.was, r.pos = 0, true, r.pos * 2)
    returning id into v_variant;
    insert into public.inventory_levels (variant_id, on_hand, low_stock_threshold, track_inventory)
    values (v_variant, 0, 5, false) on conflict do nothing;

    insert into public.product_variants (product_id, sku, title, options, price, compare_at_price, is_default, is_active, position)
    values (v_product, 'FCB-' || r.code || '-CAMELLIA', r.pack || ' / Camellia',
            jsonb_build_object('Pack', r.pack, 'Fragrance', 'Camellia'), r.price, r.was, false, true, r.pos * 2 + 1)
    returning id into v_variant;
    insert into public.inventory_levels (variant_id, on_hand, low_stock_threshold, track_inventory)
    values (v_variant, 0, 5, false) on conflict do nothing;
  end loop;

  insert into public.product_specs (product_id, group_name, label, value, position) values
    (v_product, 'General', 'পরিমাণ', 'প্রতি প্যাকেটে ৪৮ পিস', 0),
    (v_product, 'General', 'সুগন্ধ', 'রোজ, ক্যামেলিয়া', 1),
    (v_product, 'General', 'সুরক্ষা', 'প্রায় ৬ মাস', 2),
    (v_product, 'General', 'ব্যবহার', 'আলমারি, ড্রয়ার, ব্যাগ, জুতা, গাড়ি', 3);
end $$;
