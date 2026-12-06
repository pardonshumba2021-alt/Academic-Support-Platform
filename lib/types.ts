export type Role =
  | "student"
  | "tutor"
  | "editor"
  | "researcher"
  | "reviewer"
  | "employee"
  | "intern"
  | "support"
  | "operations"
  | "marketing"
  | "content_manager"
  | "hr"
  | "it_support"
  | "compliance"
  | "finance"
  | "manager"
  | "admin"
  | "auditor"
  | "partner"
  | "owner";

export interface Profile {
  id: string;
  student_code?: string;
  email: string;
  full_name: string;
  role: Role;
  phone?: string | null;
  phone_country_code?: string | null;
  whatsapp_number?: string | null;
  country?: string | null;
  city?: string | null;
  institution_type?: string | null;
  institution_name?: string | null;
  avatar_url?: string | null;
  is_suspended?: boolean;
  created_at: string;
}

export interface Service {
  id: string;
  slug: string;
  title: string;
  category: string;
  description: string;
  learning_purpose: string;
  inclusions: string;
  exclusions: string;
  format: string;
  prerequisites: string;
  turnaround_placeholder: string;
  price_placeholder: string;
  currency: string;
  is_active: boolean;
}

export interface Testimonial {
  id: string;
  name: string;
  role?: string;
  service?: string;
  quote: string;
  rating?: number;
  is_active: boolean;
  is_placeholder?: boolean;
  created_at: string;
}

export interface Order {
  id: string;
  order_code?: string;
  student_id: string;
  student_code?: string | null;
  student_full_name?: string | null;
  student_email?: string | null;
  student_phone_country_code?: string | null;
  student_whatsapp?: string | null;
  student_country?: string | null;
  student_city?: string | null;
  student_institution_type?: string | null;
  student_institution_name?: string | null;
  service_id: string;
  academic_level: string;
  subject: string;
  requested_support: string;
  deadline: string;
  referencing_style?: string;
  instructions: string;
  delivery_notes?: string | null;
  status: string;
  assigned_to?: string | null;
  integrity_flag: boolean;
  workspace_revision?: number;
  created_at: string;
  updated_at?: string;
}

export interface OrderFileRecord {
  id: string;
  order_id: string;
  file_name: string;
  file_path: string;
  file_size?: number | null;
  mime_type?: string | null;
  file_category: string;
  uploaded_by?: string | null;
  uploader_role?: string | null;
  uploader_name?: string | null;
  description?: string | null;
  is_deliverable: boolean;
  scan_status?: string | null;
  notified_at?: string | null;
  created_at: string;
}

export interface SocialLinks {
  linkedin?: string;
  tiktok?: string;
  facebook?: string;
  github?: string;
  x?: string;
  instagram?: string;
  youtube?: string;
  whatsapp?: string;
  website?: string;
  email?: string;
}

export interface SiteSettings {
  social_links: SocialLinks;
  brand: { name: string; tagline: string; logo_url?: string };
  feature_flags: {
    payments_enabled: boolean;
    ai_enabled: boolean;
    similarity_enabled: boolean;
    notifications_enabled: boolean;
  };
  contact: { email?: string; phone?: string; whatsapp?: string; address?: string };
  founders: any;
  payments: any;
  app_downloads?: {
    android_apk_url?: string;
    ios_store_url?: string;
    windows_installer_url?: string;
    macos_installer_url?: string;
  };
}
