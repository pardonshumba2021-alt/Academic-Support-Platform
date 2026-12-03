# Phase 0 — decisions, architecture, and data flow

## Design direction for owner review

Proposed brand extension: midnight navy/graphite background, sage-teal action colour, champagne-gold governance accents, serif editorial headings, and compact sans-serif information. The academic-cap mark is a typographic/vector treatment, not a claimed registered logo. No external stock photography, remote font requests, or invented trust signals are introduced.

Both founders still need to approve final brand, legal identity, jurisdiction/market, business contacts, languages, service list, integrity policy, pricing, delivery/capacity, refund rules, privacy/retention, and production launch. No personal residential address is used.

## Assumptions/decisions register

| Decision | Current treatment | Required approver |
|---|---|---|
| Exact business name | ACADEMIC SUPPORT PLATFORM | Both founders |
| Founder biographies | Existing supplied-source material; publication review remains outstanding | Each founder |
| Logo, dark palette, typography | Proposed in this release; not registered-brand claims | Both founders |
| Legal entity/jurisdiction/market | [PLACEHOLDER — OWNER TO CONFIRM] | Owners + qualified local advice |
| Services and turnaround | Candidate/approval-gated; no new confirmed promises | Owners + operational lead |
| Integrity policy and version acknowledgements | Core boundaries preserved; full versioned transaction remains to build | Owners + qualified reviewer |
| Prices, currencies, fees, deposits, refunds | [PLACEHOLDER — OWNER TO CONFIRM] | Owners + accountant |
| Accounting basis, COA, taxes, FX, reports | Not enabled for reliance | Qualified accountant |
| Payment/business accounts | Disabled, unverified account numbers removed from candidate constants | Owners + provider verification |
| Third-party AI/similarity/notifications | Not connected by this release | Owners + privacy/legal review |
| File retention/scanning/access/deletion | No new file handling enabled | Owners + security/privacy review |
| Role changes and dual approvals | Trusted administration only; not enabled through ordinary profile fields | Owners |
| Launch readiness | Not signed off | Owners + appropriate reviewers |

## Architecture and route map

Next.js App Router + React + existing Supabase Auth/PostgreSQL. No new paid service.

- Root: `PublicChrome` mounts marketing only for public routes; `workspace.css` is scoped to `.executive-workspace`.
- `/admin/*`: active owner/admin account required. `/admin/founder` overview; `/admin/orders`, `/admin/enquiries`, `/admin/users`, `/admin/audit-logs` readers; `/admin/settings` own-profile edits; `/admin/governance` and `/admin/integrations` review plans.
- `/finance/*`: active finance/admin/owner required. Invoice readers and separately gated finance implementation briefs. These pages do not query academic files.
- `/dashboard/*`: student/admin/owner access; new readers explicitly filter by the current `student_id`, even for owners inspecting their own account.
- `/tutor/*`, `/reviewer/*`: role-specific shells. Assignment/review workflow enforcement and records remain separate work; no new sensitive data reader is introduced there.
- `/design-preview`: server-flag-gated review route, `noindex`; sample data only. Disabled by default. It does not relax `/admin` or `/finance` access.
- `/auth/callback`: PKCE exchange; fixed reset-password destination. No arbitrary `next` redirect.

New data loaders call `workspaceAccess` independently of the layout. It uses verified Auth identity, reads the caller's profile, rejects suspension, and checks allowed roles. Ordinary profile changes use the caller's session under RLS, not a service-role key. New server actions/API endpoints must perform their own authorization; layout checks alone are not enough.

## Data-flow map

1. Browser → Supabase Auth: email/password over TLS to the configured Auth project. The server verifies identity with `getUser`; cookies support SSR/session refresh.
2. Authorized server components → Supabase PostgreSQL: only page-required fields are selected under caller RLS. Supabase project credentials remain deployment configuration. Public anon keys are not secret; service-role keys must never reach the browser.
3. Server → same user's browser: permitted page data. Client search/filter/details operate on the loaded subset. No record search is sent to an analytics, AI, or search provider.
4. Display-name settings → Supabase: current user's `full_name` only, validated length; the repair migration restricts browser-editable columns. No role/suspension/email-edit UI is provided.
5. Recovery → Supabase Auth email configuration: reset email contains the supported recovery link; PKCE callback exchanges the one-time code. Email delivery is the existing Auth configuration, not a new notification-provider integration.
6. Browser → public website link: explicit user navigation. No record payload is attached to the link.
7. Payments, AI, document similarity, report exports: no data flow enabled by this release.

Infrastructure storage region, encryption/backup capabilities, DPA terms, retention, incident processes, and applicable local/target-market requirements must be confirmed against the actual deployed providers. No legal-compliance claim is made.

## Permission principles and migration approach

- Retain the tested profiles recursion repair. New public signup receives student only.
- Add only the named enquiry-reader policy. It requires owner/admin and not suspended.
- Keep changes versioned and review existing custom policies before applying SQL. Neither migration disables RLS.
- Owner/admin is not a permission to bypass integrity rules or to rely on unapproved financial reports.
- Table/storage isolation, direct API access, server actions, read/write scopes, and sensitive-access logging must all be tested, not inferred from sidebar visibility.
