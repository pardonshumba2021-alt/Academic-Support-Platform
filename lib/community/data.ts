export const COMMUNITY_BUCKET = "student-community";
export const MAX_COMMUNITY_FILE = 3 * 1024 * 1024;
export const COMMUNITY_ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const COMMUNITY_FILES = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp",
  mp4: "video/mp4", webm: "video/webm",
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
export const PHOTO_TYPES: string[] = ["image/jpeg", "image/png", "image/webp"];
export type CommunityProfileCard = {
  id: string; name: string; is_founder: boolean; is_self: boolean; bio: string; study_area: string | null;
  interests: string[]; has_photo: boolean; following: boolean; blocked: boolean;
};
export type Suggestion = { user_id: string; name: string; study_area: string | null; is_founder: boolean; has_photo: boolean; reason: string };
export type Story = { id: string; author_id: string; body: string; image_key: string | null; image_type: string | null; created_at: string; expires_at: string; hidden: boolean };
export type Notice = { kind: "followed" | "liked"; actor_name: string; post_id: string | null; created_at: string; read_at: string | null };
export const avatarUrl = (id: string) => `/dashboard/messages/people/${id}/photo`;
export const storyImageUrl = (id: string) => `/dashboard/messages/stories/${id}/image`;
export const VIDEO_TYPES: string[] = ["video/mp4", "video/webm"];
export const MAX_VIDEO_FILE = 25 * 1024 * 1024;
export const MAX_VIDEO_SECONDS = 60;
export const isVideoType = (type: string | null | undefined) => Boolean(type && VIDEO_TYPES.includes(type));
export const isMediaType = (type: string | null | undefined) => Boolean(type && (PHOTO_TYPES.includes(type) || VIDEO_TYPES.includes(type)));
export const sizeLimitFor = (type: string) => (VIDEO_TYPES.includes(type) ? MAX_VIDEO_FILE : MAX_COMMUNITY_FILE);
