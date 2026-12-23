export const COMMUNITY_BUCKET = "student-community";
export const MAX_COMMUNITY_FILE = 3 * 1024 * 1024;
export const COMMUNITY_ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const COMMUNITY_FILES = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp",
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
} as const;
export const TOPICS = { general: "General discussion", experiences: "Student experiences", questions: "Questions & peer feedback", group: "Peer group", feedback: "Private founder feedback" } as const;
export type Topic = keyof typeof TOPICS;
export type Post = {
  id: string; author_id: string; author_name: string; author_is_founder: boolean; scope: Topic; group_id: string | null; parent_id: string | null;
  title: string | null; body: string; attachment_name: string | null; attachment_type: string | null;
  created_at: string; hidden: boolean;
};
export type Group = { id: string; name: string; description: string; hidden: boolean };
