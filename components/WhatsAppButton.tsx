import { MessageCircle } from "lucide-react";
import { WHATSAPP_LINK } from "@/lib/constants";
export default function WhatsAppButton({href}:{href?:string}) {
  return (
    <a href={href||WHATSAPP_LINK} target="_blank" rel="noopener noreferrer" aria-label="Chat on WhatsApp" className="fixed bottom-4 right-4 z-50 flex items-center gap-2 bg-[#25D366] text-white pl-3 pr-4 py-3 rounded-full shadow-xl font-bold text-sm hover:bg-[#1eb85a]">
      <MessageCircle className="w-6 h-6" /> WhatsApp Us
    </a>
  );
}
