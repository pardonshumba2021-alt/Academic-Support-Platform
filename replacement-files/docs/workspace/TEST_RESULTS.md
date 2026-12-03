# Actual local test results — Executive Workspace Release 1

## Build and static checks

- PASS — `npm run typecheck` after final source changes.
- PASS — production `npm run build`, Next.js 14.2.35; all 64 generated route entries completed.
- PASS — production server starts bound to `0.0.0.0`.
- Final incremental build compiled successfully. Earlier clean compilation reported a Supabase dependency's use of `process.version` in the Edge Runtime, and webpack cache-size warnings. These remain dependency/runtime-review items, not evidence of a broken production login or a completed security audit.

## Browser checks (Playwright / Chromium)

Passed against the local production server with design preview enabled and illustrative records:

1. Review root redirects to design-preview.
2. Public marketing navigation/social strip is not mounted in the workspace.
3. Ctrl+K command palette opens, filters routes, and closes with Escape.
4. Order status tabs, text search, detail modal, and Escape-close work.
5. Governance release-plan and permission tabs switch correctly.
6. Finance has its own shell, clearly gated production processing, and no invented cash/revenue values.
7. All six integration groups are shown as not enabled.
8. Eight protected routes reject signed-out access: founder, people, orders, finance overview, invoices, student settings, tutor, reviewer.
9. At 390px width, the page has no horizontal document overflow; the navigation drawer opens, navigates, and closes. Tables scroll within their own containers.
10. No uncaught browser errors or React hydration errors in the tested flows.

Screenshots were generated for the desktop founder overview, mobile overview, and finance overview. They show sample records, not the owners' production database.

## Automated accessibility subset

Axe scans with WCAG 2 A/AA, WCAG 2.1 AA, and WCAG 2.2 AA tags returned **zero violations** in the tested states:

- Founder overview, desktop.
- Open learning-request details modal.
- Governance permission table.
- Finance overview.
- Orders view, mobile.

Also implemented: labelled icon controls/dialogs, native modal focus behavior, visible focus, skip link, reduced motion, mobile drawer focus containment/return, and hidden-drawer removal from keyboard navigation. This is not a full screen-reader/manual WCAG 2.2 AA audit or certification.

## Production-preview flag check

With `WORKSPACE_DESIGN_PREVIEW=false` on a separate local production process:

- PASS — `/design-preview` returns HTTP 404.
- PASS — signed-out `/admin/founder` returns HTTP 307 to `/founder-login`.

The preview flag never bypasses real admin/finance route authentication.

## PostgreSQL-engine regression tests (PGlite)

Passed locally:

- Original profiles policy reproduces infinite recursion, SQLSTATE 42P17.
- Profiles repair executes and can be rerun.
- Both test founder IDs read their owner role and all profiles.
- Student reads own profile only; cannot change own role, suspension, identity, or another user's name.
- Student can update own permitted display-name field.
- Suspended owner loses all-profile visibility.
- Anonymous profile read is denied.
- Signup trigger creates a student profile and ignores requested owner metadata.
- New enquiry-reader migration executes and can be rerun.
- Owner can read enquiries; student and suspended owner cannot.

PGlite exercises PostgreSQL RLS behavior, not hosted Supabase Auth/email/storage infrastructure.

## What was NOT tested

No production Supabase credentials, service-role keys, real founder session, deployed database write, real recovery email, real financial transaction, provider webhook, malware scan, live file transfer, accountant report, comprehensive audit coverage, backup restore, or Vercel deployment was used/performed. No application account has been changed by these tests.

No claim is made that every inherited RLS/storage policy meets the target permission matrix. Test direct-API isolation, authenticated positive workflows, suspension/revocation, MFA, accessibility with assistive technology, low-bandwidth devices, recovery delivery, monitoring, and rollback against the actual approved production configuration.

## Reproduce the included tests

1. At app root: `npm ci`, then build/start with your safe local configuration. For the sample-design test server, use `WORKSPACE_DESIGN_PREVIEW=true`, the placeholder Supabase URL `https://example.supabase.co`, and a non-secret placeholder public key. Do not use production account credentials for browser-design tests.
2. In `tests/workspace`: `npm install`, then `npx playwright install chromium`.
3. `npm run test:database` tests isolated in-memory fixtures.
4. `npm run test:browser` expects the local preview server at `http://localhost:3000`; it produces results/screenshots in `tests/workspace/results/`.
5. Keep preview mode disabled on the actual production deployment.
