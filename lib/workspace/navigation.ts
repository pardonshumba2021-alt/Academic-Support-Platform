import { LayoutDashboard, Inbox, ClipboardList, Users, BookOpen, FileText, Wallet, Receipt, BookOpenCheck, Landmark, ArrowLeftRight, ShieldCheck, SlidersHorizontal, Plug, Activity, CalendarDays, MessageSquare, FolderLock, GraduationCap, ListChecks, CircleHelp, ChartNoAxesCombined } from "lucide-react";
export type WorkspaceKind = "founder" | "finance" | "student" | "tutor" | "reviewer";
export const founderNav = [
 { label: "WORKSPACE", items: [
  { href: "/admin/founder", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/enquiries", label: "Enquiries", icon: Inbox },
  { href: "/admin/orders", label: "Orders & delivery", icon: ClipboardList },
  { href: "/admin/users", label: "People & access", icon: Users },
 ]},
 { label: "MANAGEMENT", items: [
  { href: "/finance", label: "Finance centre", icon: Wallet },
  { href: "/admin/services", label: "Service catalogue", icon: BookOpen },
  { href: "/admin/content", label: "Content & resources", icon: FileText },
 ]},
 { label: "GOVERNANCE", items: [
  { href: "/admin/governance", label: "Decisions & launch", icon: ShieldCheck },
  { href: "/admin/audit-logs", label: "Audit trail", icon: Activity },
  { href: "/admin/integrations", label: "Integrations", icon: Plug },
  { href: "/admin/settings", label: "Workspace settings", icon: SlidersHorizontal },
 ]},
];
export const financeNav = [
 { label: "FINANCE WORKSPACE", items: [
  { href: "/finance", label: "Finance overview", icon: LayoutDashboard },
  { href: "/finance/quotes", label: "Quotes", icon: FileText },
  { href: "/finance/invoices", label: "Invoices", icon: Receipt },
  { href: "/finance/receipts", label: "Receipts & payments", icon: Wallet },
  { href: "/finance/expenses", label: "Expenses & payables", icon: Landmark },
 ]},
 { label: "BOOKS & CONTROLS", items: [
  { href: "/finance/ledger", label: "General ledger", icon: BookOpenCheck },
  { href: "/finance/cash-flow", label: "Cash flow", icon: ChartNoAxesCombined },
  { href: "/finance/balance-sheet", label: "Balance sheet", icon: Landmark },
  { href: "/finance/reconciliation", label: "Reconciliation", icon: ArrowLeftRight },
  { href: "/finance/reports", label: "Reports centre", icon: FileText },
 ]},
];
export const studentNav = [{ label: "YOUR LEARNING", items: [
 { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
 { href: "/dashboard/orders", label: "My orders", icon: ClipboardList },
 { href: "/dashboard/messages", label: "Messages", icon: MessageSquare },
 { href: "/dashboard/files", label: "Private files", icon: FolderLock },
 { href: "/dashboard/invoices", label: "Invoices", icon: Receipt },
 { href: "/dashboard/appointments", label: "Appointments", icon: CalendarDays },
 { href: "/dashboard/settings", label: "Settings & privacy", icon: SlidersHorizontal },
]}];
export const staffNav = (kind: WorkspaceKind) => [{ label: "ASSIGNED WORK", items: [
 {href: kind === "reviewer" ? "/reviewer" : "/tutor",label: "Workspace overview",icon: kind === "reviewer" ? ListChecks : GraduationCap},
]}];
export function navigationFor(kind: WorkspaceKind) { return kind === "founder" ? founderNav : kind === "finance" ? financeNav : kind === "student" ? studentNav : staffNav(kind); }
export const searchablePages = [...founderNav, ...financeNav].flatMap(s=>s.items);
