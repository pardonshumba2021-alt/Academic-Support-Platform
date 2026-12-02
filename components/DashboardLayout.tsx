import Link from "next/link";
import { LayoutDashboard, FileText, MessageSquare, FolderOpen, Receipt, Calendar, Settings, LogOut } from "lucide-react";
export default function DashboardLayout({ children, title, nav }: { children: React.ReactNode; title: string; nav?: { href: string; label: string; icon?: any }[] }) {
  const defaultNav = [
    { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { href: "/dashboard/orders", label: "My Orders", icon: FileText },
    { href: "/dashboard/messages", label: "Messages", icon: MessageSquare },
    { href: "/dashboard/files", label: "Files", icon: FolderOpen },
    { href: "/dashboard/invoices", label: "Invoices", icon: Receipt },
    { href: "/dashboard/appointments", label: "Appointments", icon: Calendar },
    { href: "/dashboard/settings", label: "Settings & Privacy", icon: Settings },
  ];
  const items = nav || defaultNav;
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 grid lg:grid-cols-[240px_1fr] gap-8">
      <aside className="bg-navy text-white rounded-xl p-4 h-fit lg:sticky lg:top-24">
        <p className="font-bold mb-4">{title}</p>
        <nav className="flex lg:flex-col gap-2 overflow-x-auto" aria-label="Dashboard">
          {items.map(item => {
            const Icon = item.icon || FileText;
            return <Link key={item.href} href={item.href} className="flex items-center gap-2 px-3 py-2 rounded hover:bg-white/10 whitespace-nowrap text-sm"><Icon className="w-4 h-4" />{item.label}</Link>;
          })}
        </nav>
      </aside>
      <main id="main" className="min-w-0">{children}</main>
    </div>
  );
}
