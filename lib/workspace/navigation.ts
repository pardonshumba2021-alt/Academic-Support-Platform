import {
  LayoutDashboard,
  Inbox,
  ClipboardList,
  Users,
  BookOpen,
  FileText,
  Wallet,
  Receipt,
  BookOpenCheck,
  Landmark,
  ArrowLeftRight,
  ShieldCheck,
  SlidersHorizontal,
  Plug,
  Activity,
  CalendarDays,
  MessageSquare,
  FolderLock,
  GraduationCap,
  ListChecks,
  ChartNoAxesCombined,
  Clock,
  AlertTriangle,
  Bell,
  Package,
  Scale,
  BadgeDollarSign,
  Radio,
} from "lucide-react";

export type WorkspaceKind =
  | "founder"
  | "finance"
  | "student"
  | "tutor"
  | "reviewer"
  | "employee";

export const founderNav = [
  {
    label: "WORKSPACE",
    items: [
      { href: "/admin/founder", label: "Live Command Center", icon: LayoutDashboard },
      { href: "/admin/community", label: "Community oversight", icon: MessageSquare },
      { href: "/admin/analytics", label: "Live Traffic & Bloggers", icon: Radio },
      { href: "/admin/orders", label: "Orders & files", icon: ClipboardList },
      { href: "/admin/appointments", label: "Appointments", icon: CalendarDays },
      { href: "/admin/enquiries", label: "Enquiries", icon: Inbox },
      { href: "/admin/notifications", label: "Notifications", icon: Bell },
      { href: "/admin/users", label: "People & access", icon: Users },
    ],
  },
  {
    label: "MANAGEMENT",
    items: [
      { href: "/admin/manage", label: "Control centre", icon: SlidersHorizontal },
      { href: "/finance", label: "Finance centre", icon: Wallet },
      { href: "/finance/payroll", label: "Payroll & employees", icon: BadgeDollarSign },
      { href: "/finance/assets", label: "Asset register", icon: Package },
      { href: "/finance/reports", label: "Reports & exports", icon: ChartNoAxesCombined },
      { href: "/admin/accounting", label: "Accounting & approvals", icon: Landmark },
      { href: "/admin/services", label: "Service catalogue", icon: BookOpen },
      { href: "/admin/content", label: "Content & resources", icon: FileText },
    ],
  },
  {
    label: "GOVERNANCE",
    items: [
      { href: "/admin/governance", label: "Decisions & launch", icon: ShieldCheck },
      { href: "/admin/audit-logs", label: "Audit trail", icon: Activity },
      { href: "/admin/integrations", label: "Integrations", icon: Plug },
      { href: "/admin/settings", label: "Workspace settings", icon: SlidersHorizontal },
    ],
  },
];

export const financeNav = [
  {
    label: "FINANCE WORKSPACE",
    items: [
      { href: "/finance", label: "Finance overview", icon: LayoutDashboard },
      { href: "/finance/quotes", label: "Quotes", icon: FileText },
      { href: "/finance/invoices", label: "Invoices", icon: Receipt },
      { href: "/finance/receipts", label: "Receipts & payments", icon: Wallet },
      { href: "/finance/expenses", label: "Expenses & payables", icon: Landmark },
      { href: "/finance/payroll", label: "Payroll & employees", icon: BadgeDollarSign },
      { href: "/finance/assets", label: "Asset register", icon: Package },
      { href: "/finance/accounting", label: "Accounting controls & journals", icon: BookOpenCheck },
    ],
  },
  {
    label: "BOOKS & CONTROLS",
    items: [
      { href: "/finance/ledger", label: "General ledger", icon: BookOpenCheck },
      { href: "/finance/profit-loss", label: "Profit or loss", icon: ChartNoAxesCombined },
      { href: "/finance/balance-sheet", label: "Balance sheet", icon: Landmark },
      { href: "/finance/cash-flow", label: "Cash flow (IAS 7)", icon: ChartNoAxesCombined },
      { href: "/finance/equity", label: "Changes in equity", icon: Scale },
      { href: "/finance/reconciliation", label: "Reconciliation", icon: ArrowLeftRight },
      { href: "/finance/reports", label: "Reports centre", icon: FileText },
      { href: "/finance/notifications", label: "Notifications", icon: Bell },
      { href: "/finance/settings", label: "Account settings", icon: SlidersHorizontal },
    ],
  },
];

export const studentNav = [
  {
    label: "YOUR LEARNING",
    items: [
      { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
      { href: "/dashboard/orders", label: "My orders", icon: ClipboardList },
      { href: "/dashboard/orders/new", label: "New order", icon: FileText },
      { href: "/dashboard/files", label: "Files & downloads", icon: FolderLock },
      { href: "/dashboard/notifications", label: "Notifications", icon: Bell },
      { href: "/dashboard/messages", label: "Discussions", icon: MessageSquare },
      { href: "/dashboard/invoices", label: "Invoices", icon: Receipt },
      { href: "/dashboard/appointments", label: "Appointments", icon: CalendarDays },
      { href: "/dashboard/settings", label: "Settings & privacy", icon: SlidersHorizontal },
    ],
  },
];

export const staffNav = (kind: WorkspaceKind) => [
  {
    label: "ASSIGNED WORK",
    items:
      kind === "reviewer"
        ? [
            { href: "/reviewer", label: "Review queue", icon: ListChecks },
            { href: "/manage/payslips", label: "My payslips", icon: BadgeDollarSign },
            { href: "/reviewer/notifications", label: "Notifications", icon: Bell },
          ]
        : [
            { href: "/tutor", label: "My cases", icon: GraduationCap },
            { href: "/tutor/notifications", label: "Notifications", icon: Bell },
            { href: "/tutor/schedule", label: "Schedule", icon: CalendarDays },
            { href: "/tutor/time-log", label: "Time log", icon: Clock },
            { href: "/tutor/escalations", label: "Escalations", icon: AlertTriangle },
            { href: "/manage/payslips", label: "My payslips", icon: BadgeDollarSign },
          ],
  },
];

export const employeeNav = [
  {
    label: "EMPLOYEE WORKSPACE",
    items: [
      { href: "/manage", label: "Authorised controls", icon: ShieldCheck },
      { href: "/manage/payslips", label: "My payslips", icon: BadgeDollarSign },
      { href: "/manage/notifications", label: "Notifications", icon: Bell },
    ],
  },
];

export function navigationFor(kind: WorkspaceKind) {
  return kind === "founder"
    ? founderNav
    : kind === "finance"
      ? financeNav
      : kind === "student"
        ? studentNav
        : kind === "employee"
          ? employeeNav
          : staffNav(kind);
}

export const searchablePages = [...founderNav, ...financeNav].flatMap((s) => s.items);
