# ACADEMIC SUPPORT PLATFORM

Founded by Pardon Shumba and Tatenda Makuvaza.

## Executive Workspace — reviewable release

This source builds on the existing Next.js/Supabase application with a distinct dark founder workspace, role-specific navigation, searchable read-only registers, safe own-profile settings, and clearly gated finance/integration modules.

**Start here:** [Workspace release/install/rollback guide](docs/workspace/RELEASE_GUIDE.md).

- [Phase 0 decisions, architecture, permissions, data flow](docs/workspace/PHASE_0_AND_ARCHITECTURE.md)
- [Remaining phased implementation and production gates](docs/workspace/REMAINING_WORK.md)
- [Actual local test outcomes and reproduction](docs/workspace/TEST_RESULTS.md)

## Local app

Install with `npm ci`. Copy `.env.example` to a local `.env.local` and configure your own project without committing secrets. Run `npm run dev`, or `npm run build` and `npm run start`.

`WORKSPACE_DESIGN_PREVIEW=true` enables a read-only sample-data route at `/design-preview` for local design review; keep it false/unset in production. Real protected routes always retain their own authorization checks.

No shared founder passwords are supplied. Never use old published default passwords or expose a service-role key. Keep RLS enabled and apply the documented migrations in order.

This release is not completion of all features in the product blueprint, a production financial system, or a legal/security/accessibility compliance certification. Payments, third-party AI processing, and similarity checking are not enabled. Business details, services, contacts, pricing, policies, and founder biographies still require appropriate owner/professional approval.
