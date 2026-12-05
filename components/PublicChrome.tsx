"use client";
import { usePathname } from "next/navigation";
import { buildFounderContacts } from "@/lib/documents/brand";
import Header from "./Header";
import Footer from "./Footer";
import WhatsAppButton from "./WhatsAppButton";

// The route boundary, not CSS hiding: marketing components are never mounted
// inside private workspaces. Layouts separately enforce authentication/RLS.
export default function PublicChrome({
  children,
  socialLinks,
  business,
  founders,
}: {
  children: React.ReactNode;
  socialLinks?: any;
  business?: any;
  founders?: any;
}) {
  const path = usePathname();
  const privateRoute = [
    "/admin",
    "/manage",
    "/finance",
    "/dashboard",
    "/tutor",
    "/reviewer",
    "/design-preview",
  ].some((p) => path === p || path.startsWith(p + "/"));
  if (privateRoute) return <>{children}</>;
  const contacts = buildFounderContacts(founders, business);
  const whatsappDigits = String(business?.whatsapp || "").replace(/\D/g, "");
  return (
    <>
      <Header socialLinks={socialLinks} business={business} founders={founders} />
      <main id="main">{children}</main>
      <Footer socialLinks={socialLinks} business={business} founders={founders} />
      <WhatsAppButton
        href={whatsappDigits ? `https://wa.me/${whatsappDigits}` : undefined}
        contacts={contacts}
      />
    </>
  );
}
