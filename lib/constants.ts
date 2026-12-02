export const PLACEHOLDER = "[PLACEHOLDER — OWNER TO CONFIRM]";
export const CONFIRM = "[CONFIRM]";
export const FEATURE_FLAGS = {
  payments_enabled: process.env.NEXT_PUBLIC_PAYMENTS_ENABLED === "true",
  ai_enabled: process.env.NEXT_PUBLIC_AI_ENABLED === "true",
  similarity_enabled: process.env.NEXT_PUBLIC_SIMILARITY_ENABLED === "true",
};
export const SOCIAL_DEFAULTS = {
  linkedin: process.env.NEXT_PUBLIC_SOCIAL_LINKEDIN || "https://linkedin.com/company/academic-support-platform",
  tiktok: process.env.NEXT_PUBLIC_SOCIAL_TIKTOK || "https://tiktok.com/@academicsupportplatform",
  facebook: process.env.NEXT_PUBLIC_SOCIAL_FACEBOOK || "https://facebook.com/academicsupportplatform",
  github: process.env.NEXT_PUBLIC_SOCIAL_GITHUB || "https://github.com/academic-support-platform",
  x: process.env.NEXT_PUBLIC_SOCIAL_X || "https://x.com/academicsupport",
  instagram: process.env.NEXT_PUBLIC_SOCIAL_INSTAGRAM || "https://instagram.com/academicsupportplatform",
  youtube: process.env.NEXT_PUBLIC_SOCIAL_YOUTUBE || "https://youtube.com/@academicsupportplatform",
  whatsapp: process.env.NEXT_PUBLIC_SOCIAL_WHATSAPP || "https://wa.me/263000000000",
};
export const SERVICE_CATEGORIES = ["Tutoring & Coaching", "Research Guidance", "Statistics & Data Analysis", "Academic Writing Instruction", "Proofreading & Editing", "Study Skills"];
