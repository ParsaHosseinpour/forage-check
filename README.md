# Forage Check

A calm, ad-free, open-source sibling PWA to [Forage](https://forages.cv) (`https://check.forages.cv`).

Scan a grocery barcode (live camera, photo capture, or manual digits), read a one-glance label summary (**Nutri-Score A–E**, **NOVA 1–4**, objective sugar/salt/sat-fat/protein/fiber/allergen/additive flags), and tap **Add to Forage** once to send it straight into your signed-in Forage Fridge (`public.fridge_items`).

No ads, no trackers, no calorie counting, and no AI health verdicts.

## Features

- **Tactile Forage design system** — Full-bleed color-blocked hero bands (`#1E6B3E` Check, `#EA6A8E` History, `#FFD23F` Profile), `Young Serif` + `Albert Sans`, warm `#FAFAF7` paper, `2px solid #2B2118` pill controls, and Forage's top-edge active tab indicator.
- **Mobile-safe barcode scanning** — Uses `barcode-detector/ponyfill` restricted to `ean_13`, `ean_8`, `upc_a`, and `upc_e`, backed by a self-hosted `/wasm/zxing_reader.wasm` binary (zero external CDN calls).
  - Live camera viewfinder with downscaled offscreen `<canvas>` decoding (`Scanning live` pill, `Scan now` full-frame + center-crop pass, 2.5 s duplicate debounce, and immediate camera teardown on close, match, unmount, or background tab).
  - **Take photo** capture/upload from both the Check hero banner and the live scanner bottom bar, decoded locally via the shared `src/lib/barcodeDecoder.js` helper.
  - Inline manual barcode input (`8–14` digits) plus **Try a sample** shortcuts (`Nutella` `3017620422003`, `Coca-Cola` `5449000000996`) when history is empty.
- **One-glance Product Verdict** — Product header, unified Nutri-Score & NOVA summary strip, compact factual label flags (UK FSA / EU per-100g/ml solid vs. drink thresholds), 2-column nutrition ledger (Calories, Sugar, Sat. Fat, Salt with sodium estimate fallback, Protein, Fiber), allergens, and collapsible additives & ingredients list.
- **One-tap sync to Forage** — Editable confirmation sheet (name, quantity, unit, category, optional `expires_on` date) inserting directly into Forage's `public.fridge_items` table under the signed-in user's RLS policy. Quantities normalize to Forage's base metric units (`g`/`ml`).
- **Local History & privacy-first Scan stats** — Stored strictly in `localStorage` (`forage-check:v1:history`, capped at 50 items):
  - History rows display allowlisted Open Food Facts thumbnails with corner Nutri-Score badges (grade-square fallback when unavailable).
  - Profile computes **Scan stats** locally in the browser (`Total scans`, `This month`, `Added to Forage`, proportional Nutri-Score `A–E` bar, NOVA `1–4` counts, and top recurring flags). Nothing is sent to a server.
- **Installable PWA** — Web app manifest (`id: "/"`, `start_url: "/"`, `scope: "/"`, `display: "standalone"`, `192×192` + `512×512` `any` & `maskable` icons), immediate `/sw.js` registration (`autoUpdate`), module-level `beforeinstallprompt` capture for the **Install app** button on Profile and dismissible chip on Check, and an iOS Safari Share-sheet hint.

## Shared Backend & Security

- Shares Supabase project **`vgwtbfnccxiaplhhhzqd`** and user accounts with Forage (Google OAuth + email/password + password reset). Sign-out uses `{ scope: 'local' }` so signing out of Forage Check does not revoke Forage or MCP sessions.
- **Cloudflare Turnstile CAPTCHA** — Uses the same `VITE_TURNSTILE_SITE_KEY` setup as Forage (`src/components/auth/TurnstileWidget.jsx`, zero npm package, single-use token reset after each email auth request). Add `check.forages.cv` to your Turnstile widget's allowed hostnames.
- **Dedicated ODbL cache table** — `public.product_nutrition_cache` ([migration](supabase/migrations/20261227070000_product_nutrition_cache.sql)): zero PII, strict length/URL/JSONB `CHECK` constraints, RLS enabled, all privileges revoked from `PUBLIC`, `anon`, and `authenticated`, and `service_role`-only grants plus debounced hit-count and pruning RPCs. Applied live to `vgwtbfnccxiaplhhhzqd`.
- **Serverless proxy (`GET /api/check?code=<digits>`)** — Validates `8–14` digits (`400` invalid, `405` non-GET), requires a valid Supabase Bearer JWT, applies two-tier sliding-window rate limiting (`60 req/min` per user, `15 req/min` upstream), checks `product_nutrition_cache` first, and calls Open Food Facts **API v3** with `User-Agent: ForageCheck/1.0 (forages.cv)` and a 6 s timeout.
  - `found`: cached **30 days** (`X-Forage-Cache: hit` / `miss`), served stale (`stale`) on upstream `429`/`5xx`/timeout without overwriting good cache rows.
  - `not_found`: cached **7 days** (`X-Forage-Cache: negative-hit`).
  - Allowed product image hosts are restricted to HTTPS `images.openfoodfacts.org`, `images.openfoodfacts.net`, and `static.openfoodfacts.org`.
- **Headers & Service Worker** — [vercel.json](vercel.json) enforces `Permissions-Policy: camera=(self), microphone=(), geolocation=()`, HSTS, `application/wasm` for `/wasm/*.wasm`, `no-cache` for `/manifest.webmanifest` and `/sw.js`, and a strict CSP with `'wasm-unsafe-eval'` (allowing only `challenges.cloudflare.com`, Google Fonts, Open Food Facts images, and `*.supabase.co`). [vite.config.js](vite.config.js) excludes `wasm/**` from Workbox precaching and `navigateFallbackDenylist`.

## Environment Variables

Copy `.env.example` to `.env.local` for local development, and configure the same values in Vercel Project Settings:

| Variable | Scope | Purpose |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Client & Server | Shared Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Client & Server | Public Supabase anon key |
| `VITE_TURNSTILE_SITE_KEY` | Client | Public Cloudflare Turnstile Site Key (never the Secret Key) |
| `SUPABASE_SERVICE_ROLE_KEY` | Server only | Used by `api/check.js` for `public.product_nutrition_cache` (**never** prefix with `VITE_` or commit) |

Also ensure `https://check.forages.cv/**` is listed under **Supabase Dashboard → Authentication → URL Configuration → Redirect URLs**, and `check.forages.cv` is listed under **Cloudflare Dashboard → Turnstile → Hostname Management**.

## Project Layout

```text
api/
  check.js                # GET /api/check?code=<digits> OFF v3 proxy
  _lib/auth.js            # Supabase Bearer JWT verification
  _lib/nutritionCache.js  # Service-role cache client & payload sanitizers
  _lib/rateLimit.js       # Two-tier sliding-window rate limiter
public/
  wasm/zxing_reader.wasm  # Self-hosted ZXing WASM reader
  icon-*.png, favicon.svg # PWA icons (192, 512, maskable 512, apple-touch-icon)
src/
  components/auth/        # AuthView + Cloudflare TurnstileWidget
  components/history/     # HistoryTab with ProductThumb rows
  components/layout/      # Full-bleed color-blocked PageBand header
  components/profile/     # ProfileTab: Install app, local Scan stats, links, sign out
  components/scanner/     # Live BarcodeScanner + photo fallback
  components/ui/          # BrandMark, Button, ProductThumb, Toast, ConfigMissing
  components/verdict/     # ProductVerdict ledger + AddToForageSheet
  hooks/                  # useAuth, useInstallPrompt
  lib/                    # barcodeDecoder, checkApi, constants, historyStore,
                          # installPrompt, productParser, scanStats, supabase, verdict
supabase/migrations/
  20261227070000_product_nutrition_cache.sql
```

## Local Development

```bash
cp .env.example .env.local
# Fill in VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, and VITE_TURNSTILE_SITE_KEY
npm install
npm run dev
```

## Checks

```bash
npm run lint
npm test
npm run build
```

## Attribution & Disclaimer

Community label data via [Open Food Facts](https://world.openfoodfacts.org) (ODbL). Informational only—always check the physical package for allergies and dietary needs.
