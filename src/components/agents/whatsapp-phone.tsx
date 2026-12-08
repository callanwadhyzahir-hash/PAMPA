"use client";

import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import {
  BatteryFull,
  Camera,
  ChevronLeft,
  Lock,
  Mic,
  Paperclip,
  Phone,
  SendHorizontal,
  Signal,
  Smile,
  Video,
  Wifi,
} from "lucide-react";

import { cn } from "@/lib/utils";

export interface PhoneMessage {
  id: string;
  /** "me" = the person holding the phone (the customer); "them" = the business. */
  from: "me" | "them";
  text: string;
  at: Date;
  /** Ticks on my messages: sent (1 grey), delivered (2 grey), read (2 blue). */
  status?: "sent" | "delivered" | "read";
}

const WA = {
  chatBg: "#efeae2",
  outgoing: "#d9fdd3",
  incoming: "#ffffff",
  teal: "#00a884",
  tickBlue: "#53bdeb",
  meta: "#667781",
};

function clock(date: Date) {
  return date.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hour12: false });
}

/** WhatsApp-style formatting: *bold*, _italic_, ~strike~ and clickable links. */
function formatWhatsapp(text: string): ReactNode[] {
  const pattern = /(https?:\/\/[^\s]+)|\*([^*\n]+)\*|_([^_\n]+)_|~([^~\n]+)~/g;
  const nodes: ReactNode[] = [];
  let last = 0;
  let match: RegExpExecArray | null;
  let key = 0;
  while ((match = pattern.exec(text))) {
    if (match.index > last) nodes.push(text.slice(last, match.index));
    if (match[1]) {
      const url = match[1].replace(/[).,;!?]+$/, "");
      const trailing = match[1].slice(url.length);
      nodes.push(
        <a key={key++} href={url} target="_blank" rel="noreferrer" className="break-all text-[#027eb5] underline-offset-2 hover:underline">
          {url}
        </a>,
      );
      if (trailing) nodes.push(trailing);
    } else if (match[2]) nodes.push(<strong key={key++}>{match[2]}</strong>);
    else if (match[3]) nodes.push(<em key={key++}>{match[3]}</em>);
    else if (match[4]) nodes.push(<s key={key++}>{match[4]}</s>);
    last = match.index + match[0].length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

function Ticks({ status }: { status: PhoneMessage["status"] }) {
  const color = status === "read" ? WA.tickBlue : WA.meta;
  if (status === "sent") {
    return (
      <svg viewBox="0 0 16 11" width="16" height="11" aria-label="Enviado" className="shrink-0">
        <path d="M11.07.65 4.6 7.2 1.93 4.5.5 5.95l4.1 4.15L12.5 2.1z" fill={color} />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 18 11" width="18" height="11" aria-label={status === "read" ? "Leído" : "Entregado"} className="shrink-0">
      <path d="M12.07.65 5.6 7.2 2.93 4.5 1.5 5.95l4.1 4.15L13.5 2.1z" fill={color} />
      <path d="m16.57.65-6.47 6.55-.9-.9-1.42 1.45 2.32 2.35L18 2.1z" fill={color} />
    </svg>
  );
}

/** Light doodle wallpaper (own drawing, WhatsApp-like feel). */
const DOODLES = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns='http://www.w3.org/2000/svg' width='120' height='120' fill='none' stroke='#d3cabd' stroke-opacity='0.55' stroke-width='1.3' stroke-linecap='round' stroke-linejoin='round'>
    <circle cx='18' cy='20' r='7'/><path d='M14 19h8M18 15v8'/>
    <path d='M58 12l6 10H52z'/><rect x='88' y='14' width='16' height='11' rx='2'/><path d='M91 14v-3h10v3'/>
    <path d='M12 62c4-6 10-6 14 0s10 6 14 0'/><circle cx='70' cy='60' r='3'/><path d='M64 70c2-4 10-4 12 0'/>
    <path d='M96 54l4 8 8 1-6 6 2 8-8-4-8 4 2-8-6-6 8-1z'/>
    <rect x='14' y='94' width='14' height='18' rx='3'/><path d='M18 98h6'/>
    <path d='M56 100h16M64 92v16'/><path d='M92 96c0-5 9-5 9 0 0 6-9 10-9 10s-9-4-9-10c0-5 9-5 9 0'/>
  </svg>`,
)}")`;

function StatusBar() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 15_000);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <div className="relative flex h-11 shrink-0 items-center justify-between bg-white px-7 text-[15px] font-semibold text-black">
      <span className="tabular-nums">{clock(now)}</span>
      <span className="absolute top-2.5 left-1/2 h-[26px] w-[96px] -translate-x-1/2 rounded-full bg-black" aria-hidden="true" />
      <span className="flex items-center gap-1.5">
        <Signal className="size-4" strokeWidth={2.5} />
        <Wifi className="size-4" strokeWidth={2.5} />
        <BatteryFull className="size-5" strokeWidth={2} />
      </span>
    </div>
  );
}

function Avatar({ name, imageUrl, size = 38 }: { name: string; imageUrl?: string | null; size?: number }) {
  if (imageUrl) {
    // eslint-disable-next-line @next/next/no-img-element -- merchant logo, arbitrary host
    return <img src={imageUrl} alt="" width={size} height={size} className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />;
  }
  return (
    <span
      aria-hidden="true"
      className="flex shrink-0 items-center justify-center rounded-full bg-[#dfe5e7] font-semibold text-[#54656f] uppercase"
      style={{ width: size, height: size, fontSize: size * 0.42 }}
    >
      {name.trim().charAt(0) || "·"}
    </span>
  );
}

function TypingBubble() {
  return (
    <div className="flex justify-start">
      <div className="relative rounded-lg rounded-tl-none bg-white px-3.5 py-3 shadow-[0_1px_0.5px_rgba(11,20,26,0.13)]">
        <BubbleTail side="left" color={WA.incoming} />
        <span className="flex gap-1" aria-label="Escribiendo">
          {[0, 1, 2].map((dot) => (
            <span
              key={dot}
              className="size-2 animate-bounce rounded-full bg-[#8696a0]"
              style={{ animationDelay: `${dot * 0.15}s`, animationDuration: "1s" }}
            />
          ))}
        </span>
      </div>
    </div>
  );
}

function BubbleTail({ side, color }: { side: "left" | "right"; color: string }) {
  return (
    <svg
      viewBox="0 0 8 13"
      width="8"
      height="13"
      aria-hidden="true"
      className={cn("absolute top-0", side === "left" ? "-left-2" : "-right-2 -scale-x-100")}
    >
      <path d="M1.53 3.57 8 12.19V0H2.81C1.03 0 .47 2.4 1.53 3.57z" fill={color} />
    </svg>
  );
}

export interface WhatsappPhoneProps {
  businessName: string;
  businessAvatarUrl?: string | null;
  messages: PhoneMessage[];
  typing: boolean;
  onSend?: (text: string) => void;
  /** Shown instead of the composer (e.g. read-only real conversations). */
  composerNote?: string;
  /** Extra chip inside the chat, under the messages (e.g. "pidió una persona"). */
  footerChip?: string;
  className?: string;
  /** "bare" fills the real screen (no device frame, no fake status bar), for showing it on an actual phone. */
  variant?: "framed" | "bare";
  /** Makes the header's back arrow clickable (e.g. to leave full screen). */
  onBack?: () => void;
}

/**
 * A phone running WhatsApp, seen from the customer's side: the business is
 * the contact, the customer's messages go out in green. Used to demo the
 * agent to prospects, so it mimics the real app closely.
 */
export function WhatsappPhone({
  businessName,
  businessAvatarUrl,
  messages,
  typing,
  onSend,
  composerNote,
  footerChip,
  className,
  variant = "framed",
  onBack,
}: WhatsappPhoneProps) {
  const bare = variant === "bare";
  const [text, setText] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = scrollRef.current;
    if (node) node.scrollTo({ top: node.scrollHeight, behavior: "smooth" });
  }, [messages.length, typing, footerChip]);

  function submit() {
    const body = text.trim();
    if (!body || !onSend) return;
    onSend(body);
    setText("");
  }

  return (
    <div
      className={cn(
        bare
          ? "h-full w-full"
          : "relative mx-auto w-full max-w-[390px] rounded-[54px] bg-[#1b1b1d] p-[11px] shadow-[0_30px_80px_-20px_rgba(0,0,0,0.55),inset_0_0_0_2px_#3a3a3c]",
        className,
      )}
    >
      <div
        className={cn(
          "flex flex-col overflow-hidden bg-white font-[system-ui,-apple-system,'Segoe_UI',Roboto,Helvetica,Arial,sans-serif]",
          bare ? "h-full pt-[env(safe-area-inset-top)]" : "h-[780px] max-h-[82dvh] rounded-[44px]",
        )}
      >
        {bare ? null : <StatusBar />}

        {/* Chat header */}
        <div className="flex shrink-0 items-center gap-2 border-b border-black/5 bg-white px-2 pt-1 pb-2 text-[#111b21]">
          {onBack ? (
            <button type="button" onClick={onBack} aria-label="Salir" className="-m-1 shrink-0 p-1">
              <ChevronLeft className="size-7 text-[#111b21]" strokeWidth={2} aria-hidden="true" />
            </button>
          ) : (
            <ChevronLeft className="size-7 shrink-0 text-[#111b21]" strokeWidth={2} aria-hidden="true" />
          )}
          <Avatar name={businessName} imageUrl={businessAvatarUrl} />
          <div className="min-w-0 flex-1 leading-tight">
            <p className="flex items-center gap-1 truncate text-[16px] font-semibold">
              <span className="truncate">{businessName}</span>
              <svg viewBox="0 0 18 18" width="16" height="16" className="shrink-0" aria-label="Cuenta verificada">
                <path d="M9 0l2.1 2.2 3-.4.6 3 2.7 1.5-1.3 2.7 1.3 2.7-2.7 1.5-.6 3-3-.4L9 18l-2.1-2.2-3 .4-.6-3L.6 11.7 1.9 9 .6 6.3l2.7-1.5.6-3 3 .4z" fill="#00a884" />
                <path d="m5.4 9.2 2.4 2.4 4.8-4.9" stroke="#fff" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </p>
            <p className="truncate text-[12.5px] text-[#667781]">
              {typing ? <span className="text-[#00a884]">escribiendo…</span> : "Cuenta de empresa"}
            </p>
          </div>
          <Video className="size-[22px] shrink-0" strokeWidth={1.8} aria-hidden="true" />
          <Phone className="mr-2 ml-4 size-[19px] shrink-0" strokeWidth={1.8} aria-hidden="true" />
        </div>

        {/* Messages */}
        <div
          ref={scrollRef}
          className="min-h-0 flex-1 overflow-y-auto px-3 py-2"
          style={{ backgroundColor: WA.chatBg, backgroundImage: DOODLES, backgroundSize: "120px 120px" }}
        >
          <div className="my-2 flex justify-center">
            <span className="rounded-lg bg-white px-3 py-1 text-[12.5px] font-medium text-[#54656f] shadow-sm">HOY</span>
          </div>
          <div className="mx-auto my-2 max-w-[92%] rounded-lg bg-[#ffeecd] px-3 py-1.5 text-center text-[12px] leading-snug text-[#54656f]">
            <Lock className="mr-1 inline size-3 -translate-y-px" aria-hidden="true" />
            Los mensajes de esta empresa están protegidos. Usa un servicio seguro de Meta para administrar el chat.
          </div>

          <div className="mt-3 space-y-[3px]">
            {messages.map((message, index) => {
              const previous = messages[index - 1];
              const firstOfGroup = !previous || previous.from !== message.from;
              const mine = message.from === "me";
              return (
                <Fragment key={message.id}>
                  <div className={cn("flex", mine ? "justify-end" : "justify-start", firstOfGroup && index > 0 && "pt-2")}>
                    <div
                      className={cn(
                        "relative max-w-[82%] rounded-lg px-2.5 pt-1.5 pb-[7px] text-[15px] leading-[1.32] text-[#111b21] shadow-[0_1px_0.5px_rgba(11,20,26,0.13)]",
                        mine ? "bg-[#d9fdd3]" : "bg-white",
                        firstOfGroup && (mine ? "rounded-tr-none" : "rounded-tl-none"),
                      )}
                    >
                      {firstOfGroup ? (
                        <BubbleTail side={mine ? "right" : "left"} color={mine ? WA.outgoing : WA.incoming} />
                      ) : null}
                      <span className="break-words whitespace-pre-wrap">{formatWhatsapp(message.text)}</span>
                      {/* Spacer so the time never overlaps the last line, like the real app. */}
                      <span className={cn("inline-block", mine ? "w-[68px]" : "w-[44px]")} aria-hidden="true" />
                      <span className="absolute right-2 bottom-1 flex items-center gap-1 text-[11px] text-[#667781]">
                        {clock(message.at)}
                        {mine ? <Ticks status={message.status ?? "read"} /> : null}
                      </span>
                    </div>
                  </div>
                </Fragment>
              );
            })}
            {typing ? (
              <div className="pt-2">
                <TypingBubble />
              </div>
            ) : null}
            {footerChip ? (
              <div className="flex justify-center pt-3">
                <span className="rounded-lg bg-white/90 px-3 py-1 text-[12px] text-[#54656f] shadow-sm">{footerChip}</span>
              </div>
            ) : null}
          </div>
        </div>

        {/* Composer */}
        <div
          className={cn("shrink-0 px-2 pt-1.5", bare ? "pb-[max(0.5rem,env(safe-area-inset-bottom))]" : "pb-6")}
          style={{ backgroundColor: WA.chatBg }}
        >
          {composerNote ? (
            <p className="rounded-full bg-white px-4 py-2.5 text-center text-[13px] text-[#667781]">{composerNote}</p>
          ) : (
            <form
              className="flex items-end gap-1.5"
              onSubmit={(event) => {
                event.preventDefault();
                submit();
              }}
            >
              <div className="flex min-h-[46px] flex-1 items-end gap-2 rounded-[24px] bg-white px-3 py-[11px] shadow-[0_1px_0.5px_rgba(11,20,26,0.13)]">
                <Smile className="size-6 shrink-0 text-[#54656f]" strokeWidth={1.7} aria-hidden="true" />
                <textarea
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      submit();
                    }
                  }}
                  rows={1}
                  maxLength={2000}
                  placeholder="Mensaje"
                  aria-label="Mensaje"
                  className="max-h-28 min-h-6 flex-1 resize-none bg-transparent text-[16px] leading-6 text-[#111b21] outline-none placeholder:text-[#8696a0] [field-sizing:content]"
                />
                <Paperclip className="size-[22px] shrink-0 -rotate-45 text-[#54656f]" strokeWidth={1.7} aria-hidden="true" />
                {text.trim() ? null : (
                  <Camera className="size-[22px] shrink-0 text-[#54656f]" strokeWidth={1.7} aria-hidden="true" />
                )}
              </div>
              <button
                type="submit"
                className="flex size-[46px] shrink-0 items-center justify-center rounded-full text-white shadow-sm transition-transform active:scale-95"
                style={{ backgroundColor: WA.teal }}
                aria-label={text.trim() ? "Enviar" : "Grabar audio"}
              >
                {text.trim() ? (
                  <SendHorizontal className="size-5 translate-x-px" fill="currentColor" strokeWidth={1.5} />
                ) : (
                  <Mic className="size-[22px]" strokeWidth={2} />
                )}
              </button>
            </form>
          )}
          {bare ? null : <div className="mx-auto mt-3 h-[5px] w-[134px] rounded-full bg-black" aria-hidden="true" />}
        </div>
      </div>
    </div>
  );
}
