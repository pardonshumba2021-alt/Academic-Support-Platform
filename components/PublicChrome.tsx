"use client";
import { usePathname } from "next/navigation";
import { buildFounderContacts } from "@/lib/documents/brand";
import Header from "./Header";
import Footer from "./Footer";
import WhatsAppButton from "./WhatsAppButton";
import AIChatbot from "./AIChatbot";
import { PublicBackBar } from "./BackButton";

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
  const brandName =
    String(business?.name || "ACADEMIC SUPPORT PLATFORM").trim() || "ACADEMIC SUPPORT PLATFORM";
  const hideFloatingAi = path === "/ai";
  return (
    <>
      <Header socialLinks={socialLinks} business={business} founders={founders} />
      <PublicBackBar />
      <main id="main">{children}</main>
      <Footer socialLinks={socialLinks} business={business} founders={founders} />
      {!hideFloatingAi && <AIChatbot brandName={brandName} />}
      <WhatsAppButton
        href={whatsappDigits ? `https://wa.me/${whatsappDigits}` : undefined}
        contacts={contacts}
      />
    </>
  );
}
