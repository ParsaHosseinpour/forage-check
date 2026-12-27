# Forage Check

A calm, ad-free, open-source sibling PWA to [Forage](https://forages.cv) (`check.forages.cv`).

Scan a grocery barcode (or type the digits), read a one-glance label summary (**Nutri-Score A–E**, **NOVA 1–4**, objective sugar/salt/sat-fat/protein/fiber/allergen/additive flags), and tap **Add to Forage** once to send it straight into your signed-in Forage Fridge (`public.fridge_items`).

## Shared Backend & Security

- Uses the same Supabase project (`vgwtbfnccxiaplhhhzqd`) and user accounts as Forage.
- Client code uses only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
- `SUPABASE_SERVICE_ROLE_KEY` is strictly server-side (Vercel env var only — never committed or prefixed with `VITE_`).
- Dedicated zero-PII, ODbL-isolated cache table: `public.product_nutrition_cache` (see [migration](supabase/migrations/20261227070000_product_nutrition_cache.sql)). RLS enabled with all access revoked from `PUBLIC`, `anon`, and `authenticated`.
- Authenticated `GET /api/check?code=<digits>` proxy queries Open Food Facts API v3 with `User-Agent: ForageCheck/1.0 (forages.cv)`, 6s timeout, 30-day `found` TTL, 7-day `not_found` TTL, stale fallback on upstream errors, and two-tier rate limiting (60/min per user, 15/min upstream).

## Local Development

```bash
cp .env.example .env.local
# Fill in VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
npm install
npm run dev
```

## Checks

```bash
npm run lint
npm test
npm run build
```

## Attribution

Community label data via [Open Food Facts](https://world.openfoodfacts.org) (ODbL). Informational only—always check the physical package for allergies and dietary needs.
