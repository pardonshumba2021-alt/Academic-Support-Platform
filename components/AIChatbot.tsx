"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Bot,
  X,
  Send,
  Sparkles,
  RotateCcw,
  Maximize2,
  ExternalLink,
  MessageCircle,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import { STARTER_SUGGESTIONS, type AssistantAction } from "@/lib/ai/assistant";

type ChatMessage = {
  id: string;
  role: "assistant" | "user";
  text: string;
  actions?: AssistantAction[];
  suggestions?: string[];
  time: string;
};

function nowLabel() {
  try {
    return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

/** Safe inline formatter (no dangerouslySetInnerHTML) supporting **bold**, *italic*, `code`. */
function renderInline(line: string, keyPrefix: string) {
  const parts: React.ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*|_[^_]+_)/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let i = 0;
  while ((match = regex.exec(line)) !== null) {
    if (match.index > last) {
      parts.push(line.slice(last, match.index));
    }
    const token = match[0];
    if (token.startsWith("**") && token.endsWith("**")) {
      parts.push(
        <strong key={`${keyPrefix}-b-${i}`} className="font-semibold text-navy">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith("`") && token.endsWith("`")) {
      parts.push(
        <code
          key={`${keyPrefix}-c-${i}`}
          className="px-1.5 py-0.5 rounded bg-slate-100 text-navy font-mono text-[11px]"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else {
      parts.push(
        <em key={`${keyPrefix}-i-${i}`} className="italic">
          {token.slice(1, -1)}
        </em>,
      );
    }
    last = match.index + token.length;
    i++;
  }
  if (last < line.length) {
    parts.push(line.slice(last));
  }
  return parts;
}

function FormattedReply({ text }: { text: string }) {
  const lines = text.split("\n");
  return (
    <div className="space-y-1.5 text-sm leading-relaxed text-slate-700">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={idx} className="h-1" />;
        if (trimmed.startsWith("• ") || trimmed.startsWith("- ")) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="text-teal font-bold mt-0.5">•</span>
              <span className="flex-1">{renderInline(trimmed.slice(2), `l${idx}`)}</span>
            </div>
          );
        }
        return (
          <p key={idx} className="break-words">
            {renderInline(line, `p${idx}`)}
          </p>
        );
      })}
    </div>
  );
}

function makeWelcome(brandName: string): ChatMessage {
  return {
    id: "welcome",
    role: "assistant",
    text:
      `Hello! 👋 I'm the built-in AI assistant for **${brandName}**.\n\n` +
      `Ask me anything about our **services**, **written quotes & pricing**, **accepted payment methods**, **academic integrity policy**, or how to contact co-founders **Pardon Shumba** and **Tatenda Makuvaza**.`,
    actions: [
      { label: "Browse Services", href: "/services", tone: "primary" },
      { label: "Payment Methods", href: "/payments", tone: "neutral" },
      { label: "Contact Founders", href: "/contact", tone: "neutral" },
    ],
    suggestions: STARTER_SUGGESTIONS.slice(0, 4),
    time: nowLabel(),
  };
}

export function AssistantChatPanel({
  mode = "widget",
  brandName = "ACADEMIC SUPPORT PLATFORM",
  onClose,
  initialPrompt,
}: {
  mode?: "widget" | "page";
  brandName?: string;
  onClose?: () => void;
  initialPrompt?: string;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>(() => [makeWelcome(brandName)]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const sentInitial = useRef(false);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  async function sendMessage(text: string) {
    const clean = text.trim().slice(0, 600);
    if (!clean || loading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      text: clean,
      time: nowLabel(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: clean }),
      });
      const data = await res.json();
      if (!res.ok || !data?.reply) {
        throw new Error(data?.error || "Unable to fetch a reply right now.");
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          text: String(data.reply),
          actions: Array.isArray(data.actions) ? data.actions : [],
          suggestions: Array.isArray(data.suggestions) ? data.suggestions : [],
          time: nowLabel(),
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "assistant",
          text: "I couldn't reach the assistant service right now. Please try again or reach our co-founders directly on the Contact page.",
          actions: [{ label: "Open Contact Page", href: "/contact", tone: "primary" }],
          suggestions: STARTER_SUGGESTIONS.slice(0, 3),
          time: nowLabel(),
        },
      ]);
    } finally {
      setLoading(false);
      inputRef.current?.focus();
    }
  }

  useEffect(() => {
    if (initialPrompt && !sentInitial.current) {
      sentInitial.current = true;
      void sendMessage(initialPrompt);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPrompt]);

  function resetChat() {
    setMessages([makeWelcome(brandName)]);
    setInput("");
    inputRef.current?.focus();
  }

  const isPage = mode === "page";

  return (
    <div
      className={
        isPage
          ? "flex flex-col bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden min-h-[460px] max-h-[75dvh]"
          : "flex flex-col bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden w-[360px] max-w-[calc(100vw-2rem)] h-[520px] max-h-[75dvh]"
      }
    >
      {/* Header */}
      <div className="bg-navy text-white px-4 py-3 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-9 h-9 rounded-full bg-amber/20 border border-amber/60 text-amber flex items-center justify-center shrink-0">
            <Bot className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-bold leading-tight truncate flex items-center gap-1.5">
              ASP AI Assistant
              <span className="inline-block w-2 h-2 rounded-full bg-[#25D366]" title="Online" />
            </p>
            <p className="text-[11px] text-white/70 truncate">
              Instant answers from live public info
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={resetChat}
            title="Start new conversation"
            aria-label="Reset conversation"
            className="p-1.5 rounded-lg hover:bg-white/10 text-white/80 hover:text-white"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          {!isPage && (
            <Link
              href="/ai"
              onClick={onClose}
              title="Open full-page assistant"
              aria-label="Open full-page assistant"
              className="p-1.5 rounded-lg hover:bg-white/10 text-white/80 hover:text-white"
            >
              <Maximize2 className="w-4 h-4" />
            </Link>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close AI assistant"
              className="p-1.5 rounded-lg hover:bg-white/10 text-white/80 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Integrity strip */}
      <div className="bg-slate-50 border-b border-slate-200 px-3.5 py-1.5 flex items-center gap-1.5 text-[11px] text-slate-600 shrink-0">
        <ShieldCheck className="w-3.5 h-3.5 text-teal shrink-0" />
        <span className="truncate">
          Built-in assistant · Public info only · Never writes assessed work
        </span>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4 bg-slate-50/50">
        {messages.map((m, idx) => {
          const isUser = m.role === "user";
          const isLatest = idx === messages.length - 1;
          return (
            <div key={m.id} className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}>
              <div
                className={
                  isUser
                    ? "bg-navy text-white rounded-2xl rounded-br-sm px-3.5 py-2.5 max-w-[85%] text-sm shadow-xs"
                    : "bg-white border border-slate-200 rounded-2xl rounded-bl-sm px-4 py-3 max-w-[92%] shadow-xs"
                }
              >
                {isUser ? (
                  <p className="whitespace-pre-wrap break-words">{m.text}</p>
                ) : (
                  <FormattedReply text={m.text} />
                )}

                {!isUser && m.actions && m.actions.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-3 pt-2.5 border-t border-slate-100">
                    {m.actions.map((a) => {
                      const cls =
                        a.tone === "whatsapp"
                          ? "bg-[#25D366] text-white hover:bg-[#1eb85a]"
                          : a.tone === "primary"
                            ? "bg-teal text-white hover:bg-teal-dark"
                            : "bg-slate-100 text-navy hover:bg-slate-200";
                      if (a.external) {
                        return (
                          <a
                            key={`${a.label}-${a.href}`}
                            href={a.href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-full transition ${cls}`}
                          >
                            {a.tone === "whatsapp" ? (
                              <MessageCircle className="w-3 h-3" />
                            ) : (
                              <ExternalLink className="w-3 h-3" />
                            )}
                            {a.label}
                          </a>
                        );
                      }
                      return (
                        <Link
                          key={`${a.label}-${a.href}`}
                          href={a.href}
                          onClick={onClose}
                          className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-full transition ${cls}`}
                        >
                          {a.label}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>

              {!isUser && isLatest && m.suggestions && m.suggestions.length > 0 && !loading && (
                <div className="flex flex-wrap gap-1.5 mt-2 max-w-[95%]">
                  {m.suggestions.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => void sendMessage(s)}
                      className="text-left text-xs bg-white border border-teal/35 text-teal hover:bg-teal hover:text-white px-2.5 py-1 rounded-full transition shadow-2xs"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}

              {m.time && (
                <span className="text-[10px] text-slate-400 mt-1 px-1">{m.time}</span>
              )}
            </div>
          );
        })}

        {loading && (
          <div className="flex items-start">
            <div className="bg-white border border-slate-200 rounded-2xl rounded-bl-sm px-3.5 py-2.5 text-xs text-slate-500 inline-flex items-center gap-2 shadow-xs">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-teal" />
              Checking live platform information…
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendMessage(input);
        }}
        className="p-3 bg-white border-t border-slate-200 flex items-center gap-2 shrink-0"
      >
        <label htmlFor={`ai-input-${mode}`} className="sr-only">
          Ask the Academic Support Platform assistant
        </label>
        <input
          id={`ai-input-${mode}`}
          ref={inputRef}
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          maxLength={600}
          placeholder="Ask about services, payments, quotes, contacts…"
          className="flex-1 min-w-0 text-sm px-3.5 py-2 rounded-full border border-slate-300 focus:border-teal outline-none text-slate-800"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          aria-label="Send message"
          className="bg-navy hover:bg-teal disabled:opacity-45 text-white p-2.5 rounded-full transition shrink-0"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}

export default function AIChatbot({
  brandName = "ACADEMIC SUPPORT PLATFORM",
}: {
  brandName?: string;
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    if (open) document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div
      className={`fixed flex flex-col items-end ${open ? "z-50" : "z-40"}`}
      style={{
        bottom: "calc(5rem + var(--asp-safe-bottom, 0px))",
        right: "calc(1rem + var(--asp-safe-right, 0px))",
      }}
    >
      {open && (
        <div className="mb-3" role="dialog" aria-label="ASP AI Assistant">
          <AssistantChatPanel
            mode="widget"
            brandName={brandName}
            onClose={() => setOpen(false)}
          />
        </div>
      )}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={open ? "Close AI Assistant" : "Open ASP AI Assistant"}
        className="flex items-center gap-2 bg-navy hover:bg-teal text-white px-4 py-2.5 rounded-full shadow-lg border border-amber/60 font-bold text-sm transition"
      >
        {open ? (
          <>
            <X className="w-4 h-4 text-amber" />
            <span>Close AI</span>
          </>
        ) : (
          <>
            <Sparkles className="w-4 h-4 text-amber" />
            <span>Ask AI</span>
          </>
        )}
      </button>
    </div>
  );
}
