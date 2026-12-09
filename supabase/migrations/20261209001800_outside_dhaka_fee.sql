-- Owner's delivery pricing: ঢাকার ভিতরে ৳70, ঢাকার বাহিরে ৳100.
-- Only changes the starting value; a charge already edited in the admin is left alone.
update public.delivery_zones set base_fee = 10000 where code = 'outside_dhaka' and base_fee = 13000;
