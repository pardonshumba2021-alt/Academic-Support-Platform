-- Set the approved standard 50% deposit / 50% balance payment terms across all services
-- in workspace_settings.commercial and align active payment/pricing FAQs.

UPDATE public.workspace_settings
SET value = jsonb_set(
  coalesce(value, '{}'::jsonb),
  '{deposit_mode}',
  to_jsonb(
    'A 50% deposit is required prior to commencement of work on all services, with the remaining 50% balance settled in full prior to delivery and release of the finished task.'::text
  ),
  true
),
updated_at = now()
WHERE key = 'commercial';

UPDATE public.faqs
SET answer = 'Every engagement is quoted in writing after our team reviews your learning goals and scope. Written quotes remain valid for 14 days, and no payment is required until you approve your quote. Once approved, a 50% deposit is required prior to commencement of work, with the remaining 50% balance settled in full prior to delivery and release of the finished task.'
WHERE id = 'd35a76a6-05f5-4636-9877-9805999ebd34';

UPDATE public.faqs
SET answer = 'Payments are accepted via manual reference only after you receive a written quote and official invoice. For all services, a 50% deposit is required prior to commencement of work, and the remaining 50% balance must be settled in full prior to delivery and release of the finished task. Accepted channels include POSB Bank Transfer (USD and ZWG/ZiG), EcoCash, InnBucks, OneMoney, and approved international transfers (USD, ZWG/ZiG, ZAR, EUR, GBP). Use your invoice number as your payment reference, then share proof of payment via WhatsApp or email for verification and an official receipt.'
WHERE id = 'e660e9bd-ac5e-4d37-b984-ffc5f25fb419';
