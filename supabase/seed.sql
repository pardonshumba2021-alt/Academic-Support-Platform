-- ACADEMIC SUPPORT PLATFORM — Seed Data (placeholders, owner to confirm)
-- Services (candidate list — NOT confirmed)
insert into public.services (slug, title, category, description, learning_purpose, inclusions, exclusions, format, prerequisites, sort_order) values
('tutoring-coaching','Tutoring and Subject Coaching','Tutoring & Coaching','One-to-one subject support','Improve understanding of subject concepts','Live sessions, practice questions, feedback','Writing assessed work for submission','Online / In-person','Prior study material',1),
('research-guidance','Research and Methodology Guidance','Research Guidance','Research design & methodology','Learn to design and critique research','Topic refinement, methodology, ethics guidance','Writing chapters for submission','Online','Research question draft',2),
('statistics-data-analysis','Statistics and Data Analysis Instruction','Statistics & Data Analysis','Learn stats & data tools','Understand and apply statistical methods','SPSS/Python/SQL/STATA instruction, interpretation','Fabricating data or results','Online','Dataset / assignment brief',3),
('academic-writing','Academic Writing Instruction','Academic Writing','Learn to write academically','Develop academic writing skills','Structure, argument, drafting guidance','Ghostwriting assessed work','Online','Your draft / outline',4),
('proofreading-editing','Proofreading or Editing (Within Institutional Rules)','Proofreading & Editing','Language & clarity support','Improve clarity within your institution''s rules','Proofreading, editing suggestions','Rewriting assessed work','Online','Your draft',5),
('study-skills','Study Skills and Academic Writing Instruction','Study Skills','Study strategies & referencing','Learn effective study and citation skills','Study plans, referencing guidance (Harvard/APA/MLA)','Fabricated citations','Online','—',6)
on conflict (slug) do nothing;

-- FAQs
insert into public.faqs (question, answer, category, sort_order) values
('What services do you offer?','Tutoring, research guidance, statistics instruction, academic writing instruction, proofreading within institutional rules, citation guidance, and study skills. Final list [CONFIRM].','Services',1),
('Will you write my assignment?','No. We never ghostwrite, fabricate data/citations, impersonate, or help evade detection. We support your learning and authorship.','Integrity',2),
('How much does it cost?','Prices from approved pricing rules [PLACEHOLDER — OWNER TO CONFIRM]. Complex work is quoted after staff review.','Pricing',3),
('How do I pay?','EcoCash, OneMoney, Innbucks, bank, card, PayPal are DISABLED until verified [CONFIRM]. Manual reference only if approved.','Payments',4),
('How fast can you help?','Turnaround is never confirmed until staff accept your order.','Deadlines',5)
on conflict do nothing;

-- Policies (placeholders)
insert into public.policies (type, version, title, content) values
('integrity','v0.1','Academic Integrity Policy','[PLACEHOLDER — OWNER TO CONFIRM] We support student learning and student-authored work. No ghostwriting, contract cheating, impersonation, fabricated data/citations, or detector evasion. Flagged requests are paused for human review. No grades/publication/detector outcomes promised.'),
('privacy','v0.1','Privacy Notice','[PLACEHOLDER — OWNER TO CONFIRM] Data minimisation, consent, retention, access/correction/export/deletion. Legal review required for Zimbabwean & target-market compliance.'),
('terms','v0.1','Terms of Service','[PLACEHOLDER — OWNER TO CONFIRM] Legal review required before launch.')
on conflict (type, version) do nothing;

-- Chart of Accounts (accountant to approve)
insert into public.chart_of_accounts (code, name, type) values
('1000','Cash & Bank','asset'),('1100','Mobile Money (EcoCash/OneMoney/Innbucks)','asset'),('1200','Accounts Receivable','asset'),('1300','Equipment & Assets','asset'),
('2000','Accounts Payable','liability'),('2100','Deposits Held','liability'),('2200','Tax Payable [CONFIRM]','liability'),
('3000','Capital / Equity','equity'),('3100','Retained Earnings','equity'),
('4000','Service Revenue','revenue'),('4100','Tutoring Revenue','revenue'),
('5000','Operating Expenses','expense'),('5100','Tutor Payouts [CONFIRM]','expense'),('5200','Software & Hosting','expense'),('5300','Transport & Office','expense'),
('6000','Tax Expense [CONFIRM]','expense')
on conflict (code) do nothing;

-- Site Settings: Social Links (EDIT THESE in Admin → Settings, or here)
insert into public.site_settings (key, value) values
('social_links', '{"linkedin":"https://linkedin.com/company/academic-support-platform","tiktok":"https://tiktok.com/@academicsupportplatform","facebook":"https://facebook.com/academicsupportplatform","github":"https://github.com/academic-support-platform","x":"https://x.com/academicsupport","instagram":"https://instagram.com/academicsupportplatform","youtube":"https://youtube.com/@academicsupportplatform","whatsapp":"https://wa.me/263000000000","website":"https://academic-support-platform.vercel.app","email":"mailto:hello@academic-support-platform.example"}'::jsonb),
('brand', '{"name":"ACADEMIC SUPPORT PLATFORM","tagline":"Learn with confidence. Study with integrity.","logo_url":"/favicon.svg"}'::jsonb),
('feature_flags', '{"payments_enabled":false,"ai_enabled":false,"similarity_enabled":false,"notifications_enabled":false}'::jsonb),
('contact', '{"email":"","phone":"","address":"Harare, Zimbabwe [CONFIRM]"}'::jsonb)
on conflict (key) do nothing;

-- Sample published resource
insert into public.content_posts (slug, title, excerpt, body, status) values
('how-to-reference-harvard','How to Reference in Harvard Style','A plain-English guide to Harvard referencing for Zimbabwean students.','[PLACEHOLDER — OWNER TO CONFIRM] Full guide to be approved by founders before publishing.','published')
on conflict (slug) do nothing;
