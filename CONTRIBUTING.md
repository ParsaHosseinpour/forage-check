# Contributing to Forage Check

Thanks for helping keep Forage Check calm, fast, and honest.

## Project scope

Forage Check does two things well:

1. Look up a grocery barcode (photo capture/upload or manual digits) and show Nutri-Score, NOVA, and factual label flags.
2. Send items you choose straight into your signed-in Forage fridge (`public.fridge_items`).

Please avoid adding ads, trackers, calorie counting, medical advice, or AI health verdicts.

## Local setup

Requirements: **Node.js 22+** and **npm**.

```bash
cp .env.example .env.local
npm install
npm run dev
```

Fill in `.env.local` using the variable names in [`.env.example`](.env.example):

- `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (public client keys shared with Forage)
- `VITE_TURNSTILE_SITE_KEY` (optional locally; public Cloudflare Turnstile Site Key)
- `SUPABASE_SERVICE_ROLE_KEY` (server-side only for `api/check.js` — **never** prefix with `VITE_` or commit real keys)

## Before opening a pull request

Run all three checks locally and make sure they pass:

```bash
npm run lint
npm test
npm run build
```

When adding or changing logic, include focused Vitest / Testing Library tests alongside the code.

## Pull requests

- Keep changes small and focused on one problem.
- Match the existing Forage design tokens in `src/index.css` (`#FAFAF7`, `#2B2118`, `#1E6B3E`, `#FFD23F`, `#F28A1E`, `#D8321F`, `#EA6A8E`) and font pairing (`Young Serif` + `Albert Sans`).
- Maintain accessible controls (`aria-label` on icon-only buttons, keyboard navigation, and `Escape` to close dialogs).

## License

By contributing, you agree that your contributions will be licensed under the [GNU AGPL-3.0](LICENSE) license.
