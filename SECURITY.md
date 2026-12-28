# Security Policy

## Reporting a Vulnerability

Please report security issues privately — **do not open a public GitHub issue** for suspected vulnerabilities.

Use GitHub's private vulnerability reporting form for this repository:

- https://github.com/ParsaHosseinpour/forage-check/security/advisories/new

Include as much detail as you can:

- What is affected (e.g., `/api/check`, Supabase RLS/migration, barcode decoder, client auth flow)
- Steps to reproduce or a minimal proof of concept
- Potential impact

If you do not see the private advisory option enabled, open a brief issue asking for a private contact channel without sharing exploit details publicly.

## Supported Versions

Only the latest deployment from the `main` branch (`https://check.forages.cv`) is actively maintained and receives security fixes.

## Scope Notes

- Never commit or share `SUPABASE_SERVICE_ROLE_KEY`, Turnstile secret keys, or user session tokens.
- Product nutrition and label data comes from Open Food Facts (ODbL) and is informational only; inaccuracies in upstream product data should be edited directly on [Open Food Facts](https://world.openfoodfacts.org).
