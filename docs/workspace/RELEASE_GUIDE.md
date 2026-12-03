# Executive Workspace — Release 1

## What this release does

Turns the existing founder area into a separate, dark executive workspace inspired by the two supplied blueprints. It is a reviewable workspace/design-and-readers release, **not completion of the full master prompt**.

- Public navigation, socials, marketing footer, floating WhatsApp, and chat do not mount inside `/admin`, `/finance`, `/dashboard`, `/tutor`, or `/reviewer`.
- A dedicated sidebar, breadcrumb, search palette, profile/sign-out menu, mobile drawer, keyboard focus, and skip link form the authenticated shell.
- Midnight/graphite surfaces, muted teal, warm-gold details, restrained serif headings, and a lightweight vector motif replace white workspace backgrounds. No remote fonts or imagery are required.
- Founder overview uses permitted Supabase profile/order/enquiry counts and recorded audit events. Missing query results are reported, not replaced with fake success values. The activity chart is order volume, **not revenue**.
- Registers support search and details: founder orders, enquiries, people, audit events, finance invoices, student orders, and student invoices. They are read-only except for the user's own display-name setting.
- Own-profile settings and password recovery remain available. Ordinary login routes owners/admins to the founder area, finance to finance, and staff to their workspace.
- Finance has a distinct shell and ten organised activity destinations. Only existing invoice documents are read. Ledger posting, financial reports, exports, reconciliation, refunds, and payment processing remain gated.
- Decisions/launch, permission principles, release roadmap, and integration-review pages make Phase 0 requirements explicit. They do not record legally meaningful approvals or constitute accountant sign-off.
- Existing service/testimonial editors remain within the dark shell. Broader content, policies, pricing, complaints, messaging, scheduling, and document workflows are explicitly marked planned where the original code was a placeholder.
- Unverified payment account details were removed from the candidate-method constants; payment copy no longer instructs people to use unapproved accounts. Public AI copy says not enabled; no external AI provider is connected.

## Install the replacement ZIP into the EXISTING repository

1. Make a repository backup/branch and record the current successful Vercel deployment for rollback. Back up the Supabase database before SQL changes.
2. Extract `executive-workspace-update.zip` on your computer.
3. Open `replacement-files/`. Copy/upload its **contents** into the root of the existing repository, preserving the `app/`, `components/`, `lib/`, `docs/`, and `supabase/` paths. Replace matching files. Do not upload the ZIP itself and do not create a nested `replacement-files` application folder.
4. The root `package.json` and `package-lock.json` are included. Install with `npm ci`. Next.js was updated from 14.2.5 to 14.2.35 within the existing major version. This is not a claim of long-term support or a complete dependency security audit.
5. Preserve your actual Vercel Production Supabase URL/public key. Do not overwrite real values with `.env.example`, which is only a template. Never commit a real `.env` file or publish a service-role key.
6. Keep `WORKSPACE_DESIGN_PREVIEW` **false or unset in Production**. This server-only flag is enabled only in the provided local review environment. It is not an authorization bypass for real admin/finance routes. `/design-preview` returns 404 with it disabled.
7. Ensure the earlier `repair_founder_access.sql` was applied in the correct Supabase project. It is included for compatibility, not as a requirement to keep resetting passwords. It does not modify Auth passwords.
8. Apply `supabase/workspace_read_access.sql` **after** that repair. It adds a founder/admin SELECT policy for enquiries, which the original schema lacked. RLS stays enabled; students are not granted enquiry access. Review custom policies first.
9. Run `npm run typecheck` and `npm run build`; commit and deploy through your existing Vercel project.
10. Test both founder accounts, normal student login, refresh, sign-out, settings, and the actual production queries. The local preview contains **illustrative** sample records only and is not connected to your database.

### Root changes matter

The separation depends on `app/layout.tsx`, `components/PublicChrome.tsx`, `components/DashboardLayout.tsx`, the new protected route layouts, and `app/workspace.css` working together. Uploading only the new founder page will not remove the public website header/footer.

## Password recovery

The previous PKCE recovery callback/reset-password pages are included. Retain the configured Supabase Site URL and allowed callback URL for your actual deployment. Request a fresh link and open it in the same browser. Never put passwords or recovery links in the repository or chat. Rotate all previously published passwords and review old sessions/history/archives.

## Important data limits

- Founder recent orders/enquiries: 25; order/enquiry registers: latest 100; people: latest 200; audit register: latest 100.
- Activity: latest 1,000 orders in six calendar months; the UI warns if truncated. Review-request count uses that window and is not an all-time/overdue count.
- Finance invoices: latest 100. Face values are grouped by currency without FX conversion; incomplete amounts are not silently zeroed. These are not receivables, cash, revenue, or accountant-approved reports.
- An empty SELECT cannot establish that no rows exist if RLS filters them out. Apply and validate the reader policy. The UI distinguishes explicit query errors from successful empty results.
- No sensitive report export is enabled. Viewing an existing log is not proof of comprehensive logging.

## Scope and production gates

Do not use this release as evidence of legal compliance, WCAG certification, accountant approval, a completed bookkeeping system, complete malware protection, or a completed security review. No real Supabase or Vercel account was accessed or changed in this workspace.

The existing database contains additional RLS/storage policies that need review. In particular, the original `authenticated storage read` policy is overly broad for student documents. **Do not upload real student academic files until per-record storage access, malware scanning, signed links, retention/deletion, and sensitive-access logs are implemented and tested.** This release does not silently rewrite your entire production security model.

The inherited new-order form is not a complete policy-version/consent transaction, capacity workflow, file pipeline, or reviewed commercial checkout. Public services, biographies, contacts, claims, languages, and policy content still need both founders' review before launch.

See `PHASE_0_AND_ARCHITECTURE.md`, `REMAINING_WORK.md`, and `TEST_RESULTS.md`.

## Rollback

- Prefer reverting the workspace-release commit or promoting your previously working Vercel deployment; restore its matching dependency lockfile and environment configuration.
- Do not restore the original recursive profiles policy or published passwords.
- The new enquiry-reader policy is additive. If it must be removed, a project administrator can drop only `workspace staff read enquiries`; first evaluate legitimate staff access impact. Do not disable RLS.
- Database restore is a separate, destructive procedure: use a tested backup/restore plan and owner approval, not a casual code rollback.
