# Accounting controls: implementation and release gates

## Installed controls

The additive Supabase migrations `accounting_controls` and `accounting_review_audit_privacy` create a separate accounting ledger. They intentionally do not alter or certify the older preliminary `chart_of_accounts`, `journal_entries`, or `journal_lines` tables. No starter accounts, tax registrations, exchange rates, or accounting decisions were inserted.

The new ledger has RLS enabled. Direct client writes to its tables are revoked. Changes use authenticated database RPCs which check active profile roles. Configuration and chart/evidence changes are owner-only. The finance role can prepare journals; configured approval and execution roles are separately checked. Professional-review evidence and its audit events are owner-only.

## User workflow

1. Open Owner control centre → **Accounting & approvals** (`/admin/accounting`).
2. Record the accountant's actual decisions: basis and reason; reporting and transaction currencies; precision/rounding; FX source/date/difference treatment; customer-advance policy; applicable tax status/rate/treatment or a documented unresolved question; preparer/approver/executor roles; period-close policy and correction authority.
3. Review and enter the chart definitions. The proposed groups shown in the screen are illustrative only. Accounts start inactive and unreviewed; an account must be explicitly reviewed and active before it can be used.
4. Record professional-review evidence with the actual person's name, qualification (or an honest statement that none is held), relationship, precise scope, review date, conclusion, and supporting reference. Internal founder review is explicitly distinguished from independent external review; the application does not verify a qualification or document.
5. Only enable posting after all required decisions are complete. The database rejects posting while tax is unresolved, key policy fields are missing, or review evidence is incomplete.
6. Prepare a complete journal, then have the separately configured approver and executor act under their own authenticated accounts. By default, preparer, approver, and executor must be different people.

## Journal guarantees and current boundaries

- A whole set of 2–100 journal lines is submitted to one PostgreSQL function/transaction. Any invalid line, invalid/unreviewed/inactive account, unbalanced debit/credit totals, or closed-period date rejects the whole submission.
- Approval and execution recheck the period and account status. Advisory transaction locks serialize period close against preparation/approval/execution.
- Posted entries are immutable. An owner may cancel an unposted journal with a reason, or prepare a linked reversal of a posted journal; reversals remain drafts and still need separate approval and execution.
- Journal entries are single-currency. The current posting function deliberately rejects any currency other than the configured reporting currency. Do not post a foreign-currency amount or mixed-currency lines until a rate capture, conversion, and exchange-difference workflow has been separately designed, approved, and tested.
- Customer advances, earned revenue, tax, and exchange accounting are entered manually under the decisions recorded by the owners/accountant. This implementation does not automate recognition, tax calculation, payment processing, reconciliation, or financial statements.
- Reopening a closed period is owner-only and audited. Corrections should follow the documented authority and linked-reversal process; do not edit posted entries.

## Production status

At initial installation, `accounting_basis`, currencies, tax jurisdiction/treatment, review evidence, and chart entries remain empty/unresolved; `posting_enabled` is false. That fail-closed state is intentional. Do not treat the app as an accountant's opinion or enable posting by entering guessed values.

The original production build was failing because `lib/management/*` source modules referenced by the latest commit were missing. The repair adds those modules, adds the accounting screens and RPC migration, and upgrades the framework/runtime dependencies. Local verification: `npm ci`, targeted `npm run lint`, `npm run typecheck`, `npm run build`, and `npm audit` (0 reported vulnerabilities).

A successful local build is not a live production acceptance test. After the code is pushed/deployed, test owner and finance sign-in, account editing, two-line balanced and unbalanced journal attempts, invalid account, unauthorized role, closed period, distinct-person approval/execution, cancellation, reversal, mobile display, and rollback. The hosted deployment remains subject to the Vercel project's deployment protection and production verification.
