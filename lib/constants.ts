export const PLACEHOLDER = "[PLACEHOLDER — OWNER TO CONFIRM]";
export const CONFIRM = "[CONFIRM]";
export const FEATURE_FLAGS = {
  payments_enabled: process.env.NEXT_PUBLIC_PAYMENTS_ENABLED === "true",
  ai_enabled: process.env.NEXT_PUBLIC_AI_ENABLED !== "false",
  similarity_enabled: process.env.NEXT_PUBLIC_SIMILARITY_ENABLED === "true", // Plagiarism checker DISABLED until licensed
};
export const SOCIAL_DEFAULTS = {
  linkedin: "https://www.linkedin.com/in/pardon-shumba",
  tiktok: "https://www.tiktok.com/@tatmansinghmaxhal?_r=1&_t=ZS-9BttAQ8yBV6",
  facebook: "https://www.facebook.com/pardon.shumba.369973",
  github: "https://github.com/academic-support-platform",
  x: "https://x.com/academicsupport",
  instagram: "https://instagram.com/academicsupportplatform",
  youtube: "https://youtube.com/@academicsupportplatform",
  whatsapp: "https://wa.me/263787700388",
};
export const WHATSAPP_NUMBER = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || "263787700388";
export const WHATSAPP_LINK = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent("Hello ACADEMIC SUPPORT PLATFORM, I need academic support. Please assist me.")}`;
export const FOUNDER_EMAILS = {
  pardon: "pardonshumba2021@gmail.com",
  tatenda: "tatendamakuvaza3@gmail.com",
  // NOTE: tatmaqinnovations@gmail.com was provided by founders — flagged as Tatmaq-affiliated. Recommend using a non-Tatmaq business email for ASP to avoid implying affiliation. Editable in Admin Settings.
};
export const PAYMENT_METHODS = [
  { id: "posb-zig", name: "POSB Zig Account", account: "500008277419", desc: "POSB — Zig (ZiG) Account", currency: "ZiG / ZWL", status: "Manual reference [CONFIRM business account]" },
  { id: "posb-usd", name: "POSB USD Account", account: "500008277435", desc: "POSB — USD Account", currency: "USD", status: "Manual reference [CONFIRM business account]" },
  { id: "innbucks", name: "InnBucks", account: "0787700388", desc: "InnBucks mobile money", currency: "USD / ZiG", status: "Manual reference [CONFIRM]" },
  { id: "ecocash", name: "EcoCash", account: "+263782514255", desc: "EcoCash mobile money", currency: "USD / ZiG", status: "Manual reference [CONFIRM]" },
  { id: "onemoney", name: "OneMoney", account: "0715879061", desc: "OneMoney mobile money", currency: "USD / ZiG", status: "Manual reference [CONFIRM]" },
  { id: "bank", name: "Bank Transfer", account: "POSB accounts above", desc: "Local & international bank transfer", currency: "USD / ZiG / EUR / GBP", status: "Manual reference [CONFIRM]" },
  { id: "card", name: "Card", account: "—", desc: "Visa/Mastercard via hosted checkout (Phase 4)", currency: "USD / EUR / GBP", status: "Disabled until verified" },
  { id: "paypal", name: "PayPal", account: "—", desc: "International clients", currency: "USD / EUR / GBP", status: "Disabled until verified" },
];
export const CURRENCIES = ["USD", "ZiG", "ZWL", "EUR", "GBP", "ZAR"];
export const LANGUAGES = [
  { code: "en", label: "English", flag: "🇬🇧" },
  { code: "sn", label: "Shona", flag: "🇿🇼" },
  { code: "sw", label: "Kiswahili", flag: "🌍" },
  { code: "zh", label: "Chinese", flag: "🇨🇳" },
];
export const SERVICE_CATEGORIES = ["Research & Methodology", "Tutoring & Coaching", "Statistics & Data Analysis", "Proofreading & Editing", "Citation & Referencing", "Study Skills & Writing", "O/A Level Projects", "Topic & Proposal"];
export const FOUNDERS = {
  pardon: {
    name: "Pardon Shumba",
    role: "Co-Founder — Social Work & Development",
    location: "Hurungwe District, Mashonaland West, Zimbabwe",
    education: "Bachelor of Social Work (Honours), Upper Second-Class (2.1), University of Zimbabwe — August 2026",
    experience: ["Field Officer, Tererai Trent International Foundation — Aug 2025–present", "Student Intern, Department of Social Development, Hurungwe — Aug 2024–Aug 2025"],
    expertise: ["Child protection", "Social welfare", "Psychosocial support", "Humanitarian assistance", "Community development", "Project coordination", "Monitoring & Evaluation", "Research"],
    reported_figures: "Portfolio reports: school-garden monitoring across 14 schools, welding initiative for 20 trainees, drought-relief data across 16 wards, 10 stakeholder workshops, 70 welfare cases handled under supervision. Figures as reported — not independently audited.",
    grant_note: "Contributed proposal documentation, community consultation & project development to a team that secured a US$45,000 Australian Embassy grant for Denderedzi Secondary School Science and Technology Centre (team grant, not individual).",
    linkedin: "https://www.linkedin.com/in/pardon-shumba",
    facebook: "https://www.facebook.com/pardon.shumba.369973",
    portfolio: "https://pardon2010.vercel.app/",
    email: "pardonshumba2021@gmail.com",
    phone: "+263 787 700 388",
  },
  tatenda: {
    name: "Tatenda Makuvaza",
    role: "Co-Founder — Forensic Accounting & Data Analysis",
    location: "Harare, Zimbabwe",
    education: "Bachelor of Science Honours in Forensic Accounting, Upper Second Class (2.1), University of Zimbabwe — Aug 2022–Jul 2026",
    experience: ["Internal Auditor, Mukumba Brothers Pvt Ltd — May 2026–Aug 2026", "Industrial Attachment, Mukumba Brothers Pvt Ltd — Sep 2024–Jul 2026"],
    expertise: ["Forensic accounting", "Fraud analytics", "Financial-crime investigations", "Audit & assurance", "Accounting information systems", "Financial risk management", "Research", "Python, SPSS, SQL, STATA, Excel"],
    research: "Research focus: public transport fraud mitigation. Project: 'A Framework to Mitigate Public Transport Fare Revenue Misappropriation — Case Study of Mukumba Brothers Zimbabwe.'",
    education_history: "Advanced Level — Nyamunga Secondary School; Ordinary Level — Fuleche Secondary School",
    languages: "English, Shona, Chinese, Kiswahili [levels CONFIRM]",
    linkedin: "https://www.linkedin.com/in/tatenda-makuvaza-27744527b",
    facebook: "https://www.facebook.com/share/1Fk9XyAFqj/?mibextid=wwXIfr",
    tiktok: "https://www.tiktok.com/@tatmansinghmaxhal?_r=1&_t=ZS-9BttAQ8yBV6",
    portfolio: "https://tatmaqdatanalyticsacademy.vercel.app",
    portfolio_note: "Portfolio currently hosted on Tatmaq domain. Tatmaq Data Analytics Academy is a separate, unrelated organisation. Academic Support Platform has no affiliation, partnership, or shared brand with Tatmaq.",
    email: "tatendamakuvaza3@gmail.com",
    alt_email: "tatmaqinnovations@gmail.com", // Provided by founder — Tatmaq-affiliated, use with caution (see note above)
    phone: "+263 782 514 255",
  },
};
export const SERVICES_LIST = [
  { slug: "research-methodology-guidance", title: "Research and Methodology Guidance", category: "Research & Methodology", price: "[PLACEHOLDER — EDIT IN ADMIN]", currency: "USD" },
  { slug: "tutoring-module-coaching", title: "Tutoring and Module Coaching", category: "Tutoring & Coaching", price: "[PLACEHOLDER — EDIT IN ADMIN]", currency: "USD" },
  { slug: "statistics-data-analysis", title: "Statistics and Data Analysis Instructions", category: "Statistics & Data Analysis", price: "[PLACEHOLDER — EDIT IN ADMIN]", currency: "USD" },
  { slug: "proofreading-editing-research", title: "Proofreading and Editing Research Projects", category: "Proofreading & Editing", price: "[PLACEHOLDER — EDIT IN ADMIN]", currency: "USD" },
  { slug: "citation-referencing-guidance", title: "Citation and Referencing Guidance", category: "Citation & Referencing", price: "[PLACEHOLDER — EDIT IN ADMIN]", currency: "USD" },
  { slug: "study-skills-academic-writing", title: "Study Skills and Academic Writing Instructions", category: "Study Skills & Writing", price: "[PLACEHOLDER — EDIT IN ADMIN]", currency: "USD" },
  { slug: "olevel-alevel-projects", title: "O Level and A Level Projects", category: "O/A Level Projects", price: "[PLACEHOLDER — EDIT IN ADMIN]", currency: "USD" },
  { slug: "research-topic-formulation", title: "Research Topic Formulation", category: "Research & Methodology", price: "[PLACEHOLDER — EDIT IN ADMIN]", currency: "USD" },
  { slug: "research-proposal-writing", title: "Research Proposal Writing Guidance", category: "Research & Methodology", price: "[PLACEHOLDER — EDIT IN ADMIN]", currency: "USD" },
];
