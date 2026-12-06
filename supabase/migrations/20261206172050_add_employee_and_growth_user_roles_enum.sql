-- Add employee, academic specialist, and business growth roles to public.user_role.
-- Committed in its own migration before seeding workspace_role_permissions (PostgreSQL 55P04 safety).
ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'manager';
ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'operations';
ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'support';
ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'marketing';
ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'content_manager';
ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'hr';
ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'it_support';
ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'compliance';
ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'employee';
ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'intern';
ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'editor';
ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'researcher';
ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'auditor';
ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'partner';
