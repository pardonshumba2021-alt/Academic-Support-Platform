-- ACADEMIC SUPPORT PLATFORM — Seed v2 (run after schema.sql + seed.sql)
-- WhatsApp, Payments, Founders, AI flags
insert into public.site_settings (key, value) values
('contact', '{"whatsapp":"263787700388","email":"","phone":"+263 787 700 388","address":"Harare, Zimbabwe [CONFIRM]"}'::jsonb),
('founders', '{"pardon_portfolio":"https://pardonshumba.example.com","tatenda_portfolio":"https://tatendamakuvaza.example.com","pardon_email":"pardonshumba2021@gmail.com","tatenda_email":"tatendamakuvaza3@gmail.com"}'::jsonb),
('payments', '{"methods":[{"id":"ecocash","name":"EcoCash","currency":"USD/ZWL","status":"Manual reference [CONFIRM]"},{"id":"innbucks","name":"InnBucks","currency":"USD/ZWL","status":"Manual reference [CONFIRM]"},{"id":"bank","name":"Bank Transfer","currency":"USD/ZWL/EUR/GBP","status":"Manual reference [CONFIRM]"},{"id":"onemoney","name":"OneMoney","currency":"USD/ZWL","status":"Manual reference [CONFIRM]"}],"currencies":["USD","ZWL","EUR","GBP","ZAR"]}'::jsonb),
('feature_flags', '{"payments_enabled":false,"ai_enabled":true,"similarity_enabled":false,"notifications_enabled":false}'::jsonb)
on conflict (key) do update set value = excluded.value;

-- Update social whatsapp to real number
update public.site_settings set value = jsonb_set(value, '{whatsapp}', '"https://wa.me/263787700388"') where key = 'social_links';
