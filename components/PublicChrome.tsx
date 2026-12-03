"use client";
import { usePathname } from "next/navigation";
import Header from "./Header";
import Footer from "./Footer";
import WhatsAppButton from "./WhatsAppButton";

// The route boundary, not CSS hiding: marketing components are never mounted
// inside private workspaces. Layouts separately enforce authentication/RLS.
export default function PublicChrome({ children, socialLinks }: { children: React.ReactNode; socialLinks?: any }) {
 const path = usePathname();
 const privateRoute = ["/admin", "/finance", "/dashboard", "/tutor", "/reviewer", "/design-preview"].some(p=>path === p || path.startsWith(p+"/"));
 if (privateRoute) return <>{children}</>;
 return <><Header socialLinks={socialLinks}/><main id="main">{children}</main><Footer socialLinks={socialLinks}/><WhatsAppButton/></>;
}
