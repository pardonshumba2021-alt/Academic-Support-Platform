# Permission Matrix — ACADEMIC SUPPORT PLATFORM
| Role | See / Do | Cannot See |
|---|---|---|
| Visitor | Public pages, services, FAQs, resources, contact | Any records/files/finance |
| Student | Own profile, orders, messages, files, quotes, invoices, receipts, feedback, revisions, consent | Others' records, internal notes, ledger |
| Tutor/Analyst | Assigned cases only: sessions, feedback, progress notes, permitted files, time log, escalation | Unassigned cases, finance ledger, user admin |
| Reviewer | Assigned quality/policy checks, decision history | Unassigned cases, finance beyond scope |
| Admin | Users, services, content, assignments, policies, complaints, capacity, reports, audit logs | Ledger edits without approval, super-admin settings |
| Finance | Quotes, invoices, receipts, payment refs, expenses, refunds, reconciliation, finance reports | Academic files |
| Owner | Sensitive settings, role assignment (MFA + audit) | — (all logged) |
Server-enforced via Supabase RLS. Test authorization & data isolation before launch.
