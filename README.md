# Forage Check

Check grocery barcodes for Nutri-Score, NOVA, and factual label flags, then add items straight to your Forage fridge.

- **App:** https://check.forages.cv
- **Companion app:** https://forages.cv ([ParsaHosseinpour/forage](https://github.com/ParsaHosseinpour/forage))

No ads, no trackers, no calorie counting, and no AI health verdicts.

## What it does

- **Photo barcode lookup & manual entry.** Uses `barcode-detector/ponyfill` restricted to `ean_13`, `ean_8`, `upc_a`, and `upc_e`, backed by a self-hosted `/wasm/zxing_reader.wasm` binary (no external CDN calls). Snap or upload a photo of a barcode from Check, Verdict, or empty History, type `8–14` digits manually, or try a sample barcode when history is empty.
- **Animated label meters.** Flat semi-circular **Nutri-Score `A–E`** arc gauge and stepped **NOVA `1–4`** bar meter, both respecting `prefers-reduced-motion`.
- **Factual label flags & nutrition ledger.** Objective UK FSA / EU per-100g (food) and per-100ml (drink) thresholds, a 2-column nutrition ledger (Calories, Sugar, Sat. Fat, Salt with sodium estimate fallback, Protein, Fiber), allergens, and collapsible additives and ingredients lists.
- **Tap-to-explain label guides.** Both meters open plain-language explainer sheets, paired with closed-by-default **How labels work** sections on Profile.
- **One-tap Add to Forage.** Opens an editable confirmation sheet (name, quantity normalized to `g`/`ml`, unit, category, optional `expires_on` date) and inserts straight into Forage's shared `public.fridge_items` table under the signed-in user's RLS policy.
- **Local history & Added to Forage stats.** Scan history stays strictly in `localStorage` (up to 50 items) with allowlisted product thumbnails and corner Nutri-Score badges. Profile computes **Added to Forage** stats locally in your browser strictly from items you buy and add to Forage (`Items added`, `This month`, Nutri-Score distribution, NOVA counts, and recurring flags).
- **Installable PWA.** Web manifest, `192×192` and `512×512` (`any` and `maskable`) icons, an **Install app** button when installable, an iOS Share-sheet hint, prompt-based service worker updates (`PwaUpdater`), and white-screen guards (`boot-guard.js`, `chunkRecovery.js`, `ErrorBoundary`).

## Screenshots

Drop 3 screenshots into `docs/screenshots/` later and uncomment the links below:

- `docs/screenshots/check.png` — Check tab (`Take photo`, manual barcode input, recent scans / samples)
- `docs/screenshots/verdict.png` — Product verdict (Nutri-Score gauge, NOVA meter, flags, nutrition ledger)
- `docs/screenshots/profile-stats.png` — Profile **Added to Forage** stats & **How labels work**

<!--
| Check | Verdict | Added to Forage stats |
| --- | --- | --- |
| ![Check screen](docs/screenshots/check.png) | ![Product verdict](docs/screenshots/verdict.png) | ![Profile stats](docs/screenshots/profile-stats.png) |
-->

## Privacy & data

- **No ads or trackers.** No analytics cookies, no third-party ad scripts, and no personal profiling.
- **Local-only history & stats.** Your checked products and **Added to Forage** stats live in `localStorage` (`forage-check:v1:history`) and are never uploaded.
- **Shared account, local sign-out.** Uses the same Supabase Auth accounts as Forage (Google OAuth + email/password). Sign-out uses `{ scope: 'local' }` so signing out of Forage Check does not sign you out of Forage or revoke MCP grants.
- **Public nutrition cache (zero PII).** `GET /api/check?code=<digits>` verifies a Supabase Bearer JWT, applies two-tier rate limiting (`60 req/min` per user, `15 req/min` upstream), and caches public Open Food Facts API v3 responses in `public.product_nutrition_cache` (RLS enabled, revoked from `PUBLIC`/`anon`/`authenticated`, `service_role`-only via the serverless proxy). Found items cache for 30 days (served stale on upstream errors); missing barcodes cache for 7 days.
- **Strict headers.** `vercel.json` serves `application/wasm` for `/wasm/*.wasm`, keeps `/sw.js`, `/boot-guard.js`, and `/manifest.webmanifest` uncached, and enforces HSTS plus a strict CSP allowing `'wasm-unsafe-eval'` only for local ZXing decoding.

> Community label data via [Open Food Facts](https://world.openfoodfacts.org) (ODbL). Informational only — always check the physical package for allergies and dietary needs.

## Tech stack

| Layer | Tech |
| --- | --- |
| Frontend | React 19, Vite 8, Tailwind CSS v4, `lucide-react`, Young Serif + Albert Sans |
| Barcode decoding | `barcode-detector/ponyfill` + self-hosted `/wasm/zxing_reader.wasm` |
| Backend & auth | Supabase (Auth + Postgres + RLS) shared with Forage |
| Proxy API | Vercel serverless function (`api/check.js`) calling Open Food Facts API v3 |
| Bot protection | Cloudflare Turnstile (email/password flows) |
| PWA | `vite-plugin-pwa` (Workbox, `registerType: 'prompt'`) |
| Testing | Vitest + Testing Library |

## Local setup

```bash
cp .env.example .env.local
npm install
npm run dev
```

Fill in `.env.local` (and the same values in Vercel Project Settings) using the keys listed in [`.env.example`](.env.example):

| Variable | Scope | Purpose |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Client & server | Shared Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Client & server | Public Supabase anon key |
| `VITE_TURNSTILE_SITE_KEY` | Client | Public Cloudflare Turnstile Site Key (never the Secret Key) |
| `SUPABASE_SERVICE_ROLE_KEY` | Server only | Used by `api/check.js` for `public.product_nutrition_cache` — never prefix with `VITE_` or commit |

For production deploys, also make sure:

- `https://check.forages.cv/**` is allowed under **Supabase Dashboard → Authentication → URL Configuration → Redirect URLs**.
- `check.forages.cv` is listed under **Cloudflare Dashboard → Turnstile → Hostname Management**.

## Verification

```bash
npm run lint
npm test
npm run build
```

## Layout

```text
api/
  check.js                # Authenticated Open Food Facts v3 proxy
  _lib/                   # auth.js, nutritionCache.js, rateLimit.js
docs/screenshots/         # Drop README screenshots here
public/
  boot-guard.js           # CSP-safe fallback for stale entry-bundle 404s
  wasm/zxing_reader.wasm  # Self-hosted ZXing WASM reader
src/
  components/auth/        # AuthView, TurnstileWidget
  components/history/     # HistoryTab
  components/layout/      # PageBand
  components/profile/     # ProfileTab (Added to Forage stats, How labels work, install, sign out)
  components/ui/          # BrandMark, Button, ConfigMissing, ErrorBoundary, ProductThumb, PwaUpdater, ScaleInfoSheet, Toast
  components/verdict/     # ProductVerdict, NutriScoreGauge, NovaMeter, AddToForageSheet
  hooks/                  # useAuth, useInstallPrompt
  lib/                    # barcodeDecoder, checkApi, chunkRecovery, constants, historyStore,
                          # installPrompt, productParser, scaleInfo, scanStats, supabase, verdict
supabase/migrations/
  20261227070000_product_nutrition_cache.sql
```

## License

Forage Check is licensed under the [GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0).

