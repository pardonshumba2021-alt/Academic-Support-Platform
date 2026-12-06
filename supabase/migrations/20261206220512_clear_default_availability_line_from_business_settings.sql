-- Remove the default placeholder phrase "Contact the partnership for current availability."
-- from workspace_settings.business.target_markets so it no longer appears anywhere in the app.
UPDATE public.workspace_settings
SET value = jsonb_set(value, '{target_markets}', '""'::jsonb, true)
WHERE key = 'business'
  AND btrim(coalesce(value->>'target_markets', '')) ~* '^contact the partnership for current availability\.?$';
