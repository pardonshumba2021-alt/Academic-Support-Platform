import { Linkedin, Facebook, Github, Twitter, Instagram, Youtube, MessageCircle, Music2, Globe, Mail } from "lucide-react";
import { SOCIAL_DEFAULTS } from "@/lib/constants";
import type { SocialLinks } from "@/lib/types";
const ICONS: Record<string, any> = { linkedin: Linkedin, facebook: Facebook, github: Github, x: Twitter, instagram: Instagram, youtube: Youtube, whatsapp: MessageCircle, tiktok: Music2, website: Globe, email: Mail };
export default function SocialLinksRow({ links, compact }: { links?: SocialLinks; compact?: boolean }) {
  const merged = { ...SOCIAL_DEFAULTS, ...(links || {}) };
  if (compact) {
    return (
      <div className="flex gap-2">
        {Object.entries(merged).filter(([, v]) => v).map(([k, v]) => { const Icon = ICONS[k] || Globe; return <a key={k} href={v as string} target="_blank" rel="noopener noreferrer" aria-label={k} className="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center hover:bg-teal"><Icon className="w-3.5 h-3.5" /></a>; })}
      </div>
    );
  }
  return (
    <div className="flex flex-wrap gap-3">
      {Object.entries(merged).filter(([, v]) => v).map(([k, v]) => { const Icon = ICONS[k] || Globe; return <a key={k} href={v as string} target="_blank" rel="noopener noreferrer" aria-label={k} className="flex items-center gap-2 border rounded-full px-4 py-2 text-sm hover:bg-teal-light"><Icon className="w-4 h-4" />{k}</a>; })}
    </div>
  );
}
