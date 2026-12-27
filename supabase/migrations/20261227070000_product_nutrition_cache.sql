-- ============================================================
--  Forage Check – Shared Open Food Facts Nutrition Cache
--  ODbL-isolated, Zero PII, service_role only
--  Target Supabase project: vgwtbfnccxiaplhhhzqd (shared with Forage)
-- ============================================================
-- Design:
--   - Dedicated table storing pure Open Food Facts v3 product & nutrition
--     snapshots (kept separate from fridge_items and Forage's recipes for
--     clean ODbL attribution/isolation).
--   - Zero user IDs, emails, IP addresses, or personal data.
--   - Strict RLS: enabled with zero anon/authenticated policies and ALL
--     privileges revoked from PUBLIC, anon, and authenticated.
--   - Only Vercel's server-side /api/check handler reads/writes via
--     SUPABASE_SERVICE_ROLE_KEY (never exposed to browser bundles or VITE_*).
--   - TTL policy enforced by api/check.js:
--       * 30 days for `found` (served stale on upstream 429/5xx/timeout)
--       * 7 days for `not_found` (negative cache prevents 404 hammering)

BEGIN;

CREATE TABLE IF NOT EXISTS public.product_nutrition_cache (
  code                  text PRIMARY KEY CHECK (code ~ '^[0-9]{8,14}$'),
  status                text NOT NULL CHECK (status IN ('found', 'not_found')),
  product_name          text CHECK (product_name IS NULL OR char_length(product_name) <= 300),
  product_name_en       text CHECK (product_name_en IS NULL OR char_length(product_name_en) <= 300),
  generic_name          text CHECK (generic_name IS NULL OR char_length(generic_name) <= 300),
  brands                text NOT NULL DEFAULT '' CHECK (char_length(brands) <= 200),
  quantity              text NOT NULL DEFAULT '' CHECK (char_length(quantity) <= 100),
  image_front_small_url text CHECK (
    image_front_small_url IS NULL
    OR (char_length(image_front_small_url) <= 500 AND image_front_small_url ~ '^https://')
  ),
  categories_tags       text[] NOT NULL DEFAULT '{}' CHECK (
    array_length(categories_tags, 1) IS NULL OR array_length(categories_tags, 1) <= 25
  ),
  allergens_tags        text[] NOT NULL DEFAULT '{}' CHECK (
    array_length(allergens_tags, 1) IS NULL OR array_length(allergens_tags, 1) <= 40
  ),
  additives_tags        text[] NOT NULL DEFAULT '{}' CHECK (
    array_length(additives_tags, 1) IS NULL OR array_length(additives_tags, 1) <= 60
  ),
  nutriscore_grade      text CHECK (nutriscore_grade IS NULL OR nutriscore_grade IN ('a', 'b', 'c', 'd', 'e')),
  nova_group            smallint CHECK (nova_group IS NULL OR nova_group BETWEEN 1 AND 4),
  nutriments            jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (
    jsonb_typeof(nutriments) = 'object' AND octet_length(nutriments::text) <= 4096
  ),
  ingredients_text      text CHECK (ingredients_text IS NULL OR char_length(ingredients_text) <= 4000),
  source                text NOT NULL DEFAULT 'open_food_facts' CHECK (source = 'open_food_facts'),
  fetched_at            timestamptz NOT NULL DEFAULT now(),
  expires_at            timestamptz NOT NULL,
  hit_count             integer NOT NULL DEFAULT 1 CHECK (hit_count >= 1),
  last_hit_at           timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_product_nutrition_cache_status_expires
  ON public.product_nutrition_cache (status, expires_at);

CREATE INDEX IF NOT EXISTS idx_product_nutrition_cache_last_hit
  ON public.product_nutrition_cache (last_hit_at);

ALTER TABLE public.product_nutrition_cache ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.product_nutrition_cache FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.product_nutrition_cache TO service_role;

-- Debounced hit counter: only writes when last_hit_at is >1 hour old to avoid
-- hot-row MVCC bloat on frequently scanned staples.
CREATE OR REPLACE FUNCTION public.record_product_nutrition_cache_hit(p_code text)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  UPDATE public.product_nutrition_cache
     SET hit_count   = hit_count + 1,
         last_hit_at = now()
   WHERE code = p_code
     AND last_hit_at < now() - interval '1 hour';
$$;

REVOKE ALL ON FUNCTION public.record_product_nutrition_cache_hit(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_product_nutrition_cache_hit(text) TO service_role;

-- Cleanup helper: drops expired negative entries and enforces a hard row cap
-- (oldest not_found first, then least-recently-hit entries) to protect free-tier storage.
CREATE OR REPLACE FUNCTION public.prune_product_nutrition_cache(p_max_rows integer DEFAULT 50000)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_deleted integer := 0;
  v_excess  integer := 0;
  v_trimmed integer := 0;
BEGIN
  DELETE FROM public.product_nutrition_cache
   WHERE status = 'not_found'
     AND expires_at < now();
  GET DIAGNOSTICS v_deleted = ROW_COUNT;

  SELECT GREATEST(0, count(*) - GREATEST(1000, COALESCE(p_max_rows, 50000)))
    INTO v_excess
    FROM public.product_nutrition_cache;

  IF v_excess > 0 THEN
    WITH doomed AS (
      SELECT code
        FROM public.product_nutrition_cache
       ORDER BY (status = 'not_found') DESC, last_hit_at ASC
       LIMIT v_excess
    )
    DELETE FROM public.product_nutrition_cache p
     USING doomed d
     WHERE p.code = d.code;
    GET DIAGNOSTICS v_trimmed = ROW_COUNT;
    v_deleted := v_deleted + v_trimmed;
  END IF;

  RETURN v_deleted;
END;
$$;

REVOKE ALL ON FUNCTION public.prune_product_nutrition_cache(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prune_product_nutrition_cache(integer) TO service_role;

COMMIT;
