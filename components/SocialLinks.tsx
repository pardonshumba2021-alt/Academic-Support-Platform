import { Linkedin, Facebook, Github, Twitter, Instagram, Youtube, MessageCircle, Music2, Globe } from "lucide-react";
import { SOCIAL_DEFAULTS } from "@/lib/constants";
import type { SocialLinks } from "@/lib/types";
const ICONS: Record<string, any> = { linkedin: Linkedin, facebook: Facebook, github: Github, x: Twitter, instagram: Instagram, youtube: Youtube, whatsapp: MessageCircle, tiktok: Music2, website: Globe };
export default function SocialLinksRow({ links }: { links?: SocialLinks }) {
  const merged = { ...SOCIAL_DEFAULTS, ...(links || {}) };
  return (
    <div className="flex flex-wrap gap-3">
      {Object.entries(merged).filter(([, v]) => v).map(([k, v]) => {
        const Icon = ICONS[k] || Globe;
        return <a key={k} href={v as string} target="_blank" rel="noopener noreferrer" aria-label={k} className="flex items-center gap-2 border rounded-full px-4 py-2 text-sm hover:bg-teal-light"><Icon className="w-4 h-4" />{k}</a>;
      })}
    </div>
  );
}
