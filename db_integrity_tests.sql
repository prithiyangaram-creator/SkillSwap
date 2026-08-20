-- ==============================================================================
-- SKILLSWAP DATABASE INTEGRITY TESTS
-- Run this script in the Supabase SQL Editor.
-- It checks for orphaned foreign keys and validates RLS configurations.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. ORPHANED FOREIGN KEY CHECKS
-- Expected result for all queries: 0 rows returned.
-- If any rows are returned, it means there is an orphaned record.
-- ------------------------------------------------------------------------------

-- 1.1 Check services.seller_id -> users.id
SELECT 'services.seller_id is orphaned' AS issue, s.id as record_id
FROM public.services s
LEFT JOIN public.users u ON s.seller_id = u.id
WHERE u.id IS NULL;

-- 1.2 Check services.category_id -> categories.id
SELECT 'services.category_id is orphaned' AS issue, s.id as record_id
FROM public.services s
LEFT JOIN public.categories c ON s.category_id = c.id
WHERE s.category_id IS NOT NULL AND c.id IS NULL;

-- 1.3 Check skills.category_id -> categories.id
SELECT 'skills.category_id is orphaned' AS issue, sk.id as record_id
FROM public.skills sk
LEFT JOIN public.categories c ON sk.category_id = c.id
WHERE sk.category_id IS NOT NULL AND c.id IS NULL;

-- 1.4 Check swap_offers.user_id -> users.id
SELECT 'swap_offers.user_id is orphaned' AS issue, so.id as record_id
FROM public.swap_offers so
LEFT JOIN public.users u ON so.user_id = u.id
WHERE u.id IS NULL;

-- 1.5 Check swap_offers.offering_skill_id -> skills.id
SELECT 'swap_offers.offering_skill_id is orphaned' AS issue, so.id as record_id
FROM public.swap_offers so
LEFT JOIN public.skills sk ON so.offering_skill_id = sk.id
WHERE sk.id IS NULL;

-- 1.6 Check swap_offers.wanting_skill_id -> skills.id
SELECT 'swap_offers.wanting_skill_id is orphaned' AS issue, so.id as record_id
FROM public.swap_offers so
LEFT JOIN public.skills sk ON so.wanting_skill_id = sk.id
WHERE sk.id IS NULL;

-- 1.7 Check swap_offers.matched_offer_id -> swap_offers.id
SELECT 'swap_offers.matched_offer_id is orphaned' AS issue, so.id as record_id
FROM public.swap_offers so
LEFT JOIN public.swap_offers mo ON so.matched_offer_id = mo.id
WHERE so.matched_offer_id IS NOT NULL AND mo.id IS NULL;

-- 1.8 Check orders.buyer_id -> users.id
SELECT 'orders.buyer_id is orphaned' AS issue, o.id as record_id
FROM public.orders o
LEFT JOIN public.users u ON o.buyer_id = u.id
WHERE u.id IS NULL;

-- 1.9 Check orders.service_id -> services.id
SELECT 'orders.service_id is orphaned' AS issue, o.id as record_id
FROM public.orders o
LEFT JOIN public.services s ON o.service_id = s.id
WHERE o.service_id IS NOT NULL AND s.id IS NULL;

-- 1.10 Check orders.swap_offer_id -> swap_offers.id
SELECT 'orders.swap_offer_id is orphaned' AS issue, o.id as record_id
FROM public.orders o
LEFT JOIN public.swap_offers so ON o.swap_offer_id = so.id
WHERE o.swap_offer_id IS NOT NULL AND so.id IS NULL;

-- 1.11 Check reviews.order_id -> orders.id
SELECT 'reviews.order_id is orphaned' AS issue, r.id as record_id
FROM public.reviews r
LEFT JOIN public.orders o ON r.order_id = o.id
WHERE o.id IS NULL;

-- 1.12 Check messages.order_id -> orders.id
SELECT 'messages.order_id is orphaned' AS issue, m.id as record_id
FROM public.messages m
LEFT JOIN public.orders o ON m.order_id = o.id
WHERE o.id IS NULL;

-- 1.13 Check messages.sender_id -> users.id
SELECT 'messages.sender_id is orphaned' AS issue, m.id as record_id
FROM public.messages m
LEFT JOIN public.users u ON m.sender_id = u.id
WHERE u.id IS NULL;

-- ------------------------------------------------------------------------------
-- 2. RLS POLICY CHECKS
-- Expected result: 0 rows returned.
-- If any rows are returned, it means a table has RLS ENABLED but NO POLICIES DEFINED,
-- which effectively locks out all users from that table.
-- ------------------------------------------------------------------------------

SELECT 
    'Missing RLS Policy' as issue,
    c.relname as table_name
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' 
  AND c.relkind = 'r' 
  AND c.relrowsecurity = true 
  AND NOT EXISTS (
      SELECT 1 FROM pg_policy p WHERE p.polrelid = c.oid
  );

-- ------------------------------------------------------------------------------
-- 3. SEED DATA UNIQUENESS (UUIDs)
-- Expected result: 0 rows returned.
-- Checks if any tables have duplicated IDs (which shouldn't happen if they are PKs,
-- but good to verify if seed scripts inserted raw data ignoring constraints, though 
-- PG would usually block that. We also check for duplicate names/emails).
-- ------------------------------------------------------------------------------

SELECT 'Duplicate email in users' AS issue, email, COUNT(*) as count 
FROM public.users GROUP BY email HAVING COUNT(*) > 1;

SELECT 'Duplicate skill name in skills' AS issue, name, COUNT(*) as count 
FROM public.skills GROUP BY name HAVING COUNT(*) > 1;

-- ==============================================================================
-- END OF TESTS
-- ==============================================================================
