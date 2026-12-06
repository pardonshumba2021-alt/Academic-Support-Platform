import type { Role } from "@/lib/types";

export type RoleCategory = "leadership" | "employees" | "academic" | "external";

export type RoleMeta = {
  key: Role;
  label: string;
  shortLabel: string;
  category: RoleCategory;
  summary: string;
  homeRoute: string;
  isNewGrowthRole?: boolean;
};

export const ROLE_CATEGORY_LABELS: Record<RoleCategory, string> = {
  leadership: "Leadership & Administration",
  employees: "Employee Departments",
  academic: "Academic Delivery & Quality",
  external: "Learners & External Partners",
};

export const ROLE_CATALOG: RoleMeta[] = [
  // Leadership & Administration
  {
    key: "owner",
    label: "Founder / Owner",
    shortLabel: "Founder · Owner",
    category: "leadership",
    summary: "Full authority, approvals, access control, and protected recovery lock.",
    homeRoute: "/admin/founder",
  },
  {
    key: "admin",
    label: "Platform Administrator",
    shortLabel: "Admin",
    category: "leadership",
    summary: "Day-to-day platform administration across operations, services, content, and finance.",
    homeRoute: "/admin/founder",
  },
  {
    key: "manager",
    label: "General Manager",
    shortLabel: "Manager",
    category: "leadership",
    summary: "Senior employee overseeing daily operations, order allocation, services, and content.",
    homeRoute: "/manage",
    isNewGrowthRole: true,
  },

  // Employee Departments
  {
    key: "operations",
    label: "Operations Coordinator",
    shortLabel: "Operations",
    category: "employees",
    summary: "Assigns orders to academic staff, monitors turnaround deadlines, and handles escalations.",
    homeRoute: "/manage",
    isNewGrowthRole: true,
  },
  {
    key: "support",
    label: "Student Support Officer",
    shortLabel: "Support",
    category: "employees",
    summary: "Front-desk employee handling student enquiries, onboarding, WhatsApp/email triage, and complaints.",
    homeRoute: "/manage",
    isNewGrowthRole: true,
  },
  {
    key: "finance",
    label: "Finance & Accounting Officer",
    shortLabel: "Finance",
    category: "employees",
    summary: "Manages quotes, invoices, receipts, expenses, IAS 21 journals, and payment proof reviews.",
    homeRoute: "/finance",
  },
  {
    key: "content_manager",
    label: "Content & Catalogue Manager",
    shortLabel: "Content Mgr",
    category: "employees",
    summary: "Updates service catalogue descriptions, study resources, FAQs, guides, and pricing copy.",
    homeRoute: "/manage",
    isNewGrowthRole: true,
  },
  {
    key: "marketing",
    label: "Marketing & Growth Officer",
    shortLabel: "Marketing",
    category: "employees",
    summary: "Publishes testimonials, campaigns, social links, and referral outreach content.",
    homeRoute: "/manage",
    isNewGrowthRole: true,
  },
  {
    key: "hr",
    label: "HR & People Coordinator",
    shortLabel: "HR",
    category: "employees",
    summary: "Supports employee & tutor onboarding, policies, capacity planning, and staffing records.",
    homeRoute: "/manage",
    isNewGrowthRole: true,
  },
  {
    key: "it_support",
    label: "IT & Systems Support",
    shortLabel: "IT Support",
    category: "employees",
    summary: "Maintains technical workspace settings, integrations, app download links, and troubleshooting.",
    homeRoute: "/manage",
    isNewGrowthRole: true,
  },
  {
    key: "compliance",
    label: "Integrity & Compliance Officer",
    shortLabel: "Compliance",
    category: "employees",
    summary: "Oversees academic integrity flags, policies, privacy compliance, and governance trail.",
    homeRoute: "/manage",
    isNewGrowthRole: true,
  },
  {
    key: "employee",
    label: "General Employee / Staff",
    shortLabel: "Employee",
    category: "employees",
    summary: "Salaried office assistant or multi-purpose staff; starts locked until Owner enables modules.",
    homeRoute: "/manage",
    isNewGrowthRole: true,
  },
  {
    key: "intern",
    label: "Trainee / Intern",
    shortLabel: "Intern",
    category: "employees",
    summary: "Supervised junior employee / graduate trainee with strict least-privilege default access.",
    homeRoute: "/manage",
    isNewGrowthRole: true,
  },

  // Academic Delivery & Quality
  {
    key: "tutor",
    label: "Academic Tutor / Coach",
    shortLabel: "Tutor",
    category: "academic",
    summary: "Subject coach guiding learners and uploading deliverables on assigned orders only.",
    homeRoute: "/tutor",
  },
  {
    key: "editor",
    label: "Editor & Proofreader",
    shortLabel: "Editor",
    category: "academic",
    summary: "Specialist handling language editing, formatting, and citation styles on assigned orders.",
    homeRoute: "/tutor",
    isNewGrowthRole: true,
  },
  {
    key: "researcher",
    label: "Research & Data Specialist",
    shortLabel: "Researcher",
    category: "academic",
    summary: "Methodology, statistics (SPSS/R/STATA/Python), and literature coaching on assigned orders.",
    homeRoute: "/tutor",
    isNewGrowthRole: true,
  },
  {
    key: "reviewer",
    label: "Academic Quality Reviewer",
    shortLabel: "Reviewer",
    category: "academic",
    summary: "Independently reviews completed work, citations, and academic integrity prior to release.",
    homeRoute: "/reviewer",
  },

  // Learners & External Partners
  {
    key: "student",
    label: "Student / Learner",
    shortLabel: "Student",
    category: "external",
    summary: "Submits support requests, exchanges private files, and uploads proof of payment.",
    homeRoute: "/dashboard",
  },
  {
    key: "auditor",
    label: "External / Internal Auditor",
    shortLabel: "Auditor",
    category: "external",
    summary: "Independent assurance role for inspecting audit history once delegated by an Owner.",
    homeRoute: "/manage",
    isNewGrowthRole: true,
  },
  {
    key: "partner",
    label: "Institutional / Affiliate Partner",
    shortLabel: "Partner",
    category: "external",
    summary: "University, student union, or campus referral partner with restricted external access.",
    homeRoute: "/manage",
    isNewGrowthRole: true,
  },
];

export const ALL_ROLES: Role[] = ROLE_CATALOG.map((r) => r.key);

export const MATRIX_ROLES: RoleMeta[] = ROLE_CATALOG.filter((r) => r.key !== "owner");

export const DELIVERY_STAFF_ROLES: Role[] = ["tutor", "editor", "researcher"];

export const ORDER_REASSIGN_ROLES: Role[] = ["owner", "admin", "manager", "operations"];

export const ROLE_META_MAP: Record<string, RoleMeta> = Object.fromEntries(
  ROLE_CATALOG.map((r) => [r.key, r]),
);

export function roleLabel(role: string): string {
  return ROLE_META_MAP[role]?.label || role.replace(/_/g, " ");
}

export function roleShortLabel(role: string): string {
  return ROLE_META_MAP[role]?.shortLabel || role.replace(/_/g, " ");
}

export function roleHomeRoute(role: string): string {
  return ROLE_META_MAP[role]?.homeRoute || "/dashboard";
}

export function roleWorkspaceKind(
  role: string,
): "founder" | "finance" | "student" | "tutor" | "reviewer" | "employee" {
  if (role === "owner" || role === "admin") return "founder";
  if (role === "finance") return "finance";
  if (role === "reviewer") return "reviewer";
  if (role === "student") return "student";
  if (role === "tutor" || role === "editor" || role === "researcher") return "tutor";
  return "employee";
}
