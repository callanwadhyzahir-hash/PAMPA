'use client';

import { Fragment, useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { ArrowUp, MessageCircle, Sparkles, X } from 'lucide-react';

import { buildWhatsAppUrl, normalizeWhatsappDigits } from '@/lib/whatsapp';
import {
  storefrontService,
  type StoreChatMessage,
  type StoreChatStatus,
} from '@/services/storefront/storefront.service';

import { useCart } from './cart-context';
import { useCatalog } from './catalog-context';
import { WhatsappBubble } from './whatsapp-bubble';

const SESSION_KEY_PREFIX = 'pampa-store-chat-session:';
const GREETING_DISMISSED_KEY = 'pampa-store-chat-greeting-dismissed';
const GREETING_DELAY_MS = 4000;
const POLL_MS = 5000;

const QUICK_REPLIES = [
  '¿Qué equipos tienen disponibles?',
  'Quiero cotizar mi iPhone usado',
  '¿Dónde están y qué horarios tienen?',
  'Quiero hablar con un vendedor',
];

function newSessionId() {
  const bytes = new Uint8Array(18);
  window.crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** The visitor's chat id for this store, kept in the browser so the chat survives reloads. */
function sessionFor(slug: string) {
  const key = `${SESSION_KEY_PREFIX}${slug}`;
  let session = window.localStorage.getItem(key);
  if (!session) {
    session = newSessionId();
    window.localStorage.setItem(key, session);
  }
  return session;
}

const URL_PATTERN = /(https?:\/\/[^\s)]+)/g;

/** Short label for a link the assistant sends (store links read as actions). */
function linkLabel(url: string) {
  if (url.includes('/equipo/')) return 'Ver equipo';
  if (url.includes('/producto/')) return 'Ver producto';
  if (url.includes('/plan-canje')) return 'Cotizar en la tienda';
  if (/\/c\/[^/]+\/?$/.test(url)) return 'Ir a la tienda';
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/** Plain text with clickable links and **bold**, nothing else (the bot writes chat-style text). */
function MessageText({ text }: { text: string }) {
  const parts = text.split(URL_PATTERN);
  return (
    <>
      {parts.map((part, index) => {
        if (index % 2 === 1) {
          const clean = part.replace(/[.,;:!?]+$/, '');
          const tail = part.slice(clean.length);
          return (
            <Fragment key={index}>
              <a
                href={clean}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-[#0066cc] underline-offset-2 hover:underline"
              >
                {linkLabel(clean)} ›
              </a>
              {tail}
            </Fragment>
          );
        }
        const bold = part.split(/\*\*(.+?)\*\*/g);
        return (
          <Fragment key={index}>
            {bold.map((chunk, i): ReactNode => (i % 2 === 1 ? <strong key={i}>{chunk}</strong> : chunk))}
          </Fragment>
        );
      })}
    </>
  );
}

function Bubble({ message, agentName }: { message: StoreChatMessage; agentName: string }) {
  const mine = message.role === 'user';
  return (
    <div className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
      {message.role === 'human' ? (
        <span className="mb-0.5 px-1 text-[11px] font-medium text-[#0071e3]">Vendedor</span>
      ) : null}
      <div
        aria-label={mine ? 'Vos' : message.role === 'human' ? 'Vendedor' : agentName}
        className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-[14px] leading-snug whitespace-pre-wrap [overflow-wrap:anywhere] ${
          mine ? 'rounded-br-md bg-[#0071e3] text-white' : 'rounded-bl-md bg-[#f0f0f3] text-[#1d1d1f]'
        }`}
      >
        <MessageText text={message.content} />
      </div>
    </div>
  );
}

function ChatPanel({
  slug,
  agentName,
  storeName,
  whatsapp,
  onClose,
}: {
  slug: string;
  agentName: string;
  storeName: string;
  whatsapp: string | null;
  onClose: () => void;
}) {
  const [session] = useState(() => sessionFor(slug));
  const [messages, setMessages] = useState<StoreChatMessage[]>([]);
  const [pending, setPending] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [humanAttending, setHumanAttending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  /** While a message is in flight the send response is the source of truth: polls would show it twice. */
  const sendingRef = useRef(false);

  const load = useCallback(async () => {
    if (sendingRef.current) return;
    try {
      const thread = await storefrontService.getChatMessages(slug, session);
      if (sendingRef.current) return;
      setMessages(thread.messages);
      setHumanAttending(thread.botPaused);
    } catch {
      // Polling: keep what is on screen.
    }
  }, [slug, session]);

  useEffect(() => {
    const first = window.setTimeout(() => void load(), 0);
    const timer = window.setInterval(() => void load(), POLL_MS);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [load]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' });
  }, [messages.length, pending]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  async function send(value: string) {
    const body = value.trim();
    if (!body || pending) return;
    sendingRef.current = true;
    setPending(body);
    setText('');
    setError(null);
    try {
      const thread = await storefrontService.sendChatMessage(slug, session, body);
      setMessages(thread.messages);
      setHumanAttending(thread.botPaused);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudo enviar el mensaje.');
      setText(body);
    } finally {
      sendingRef.current = false;
      setPending(null);
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    void send(text);
  }

  const empty = messages.length === 0 && !pending;

  return (
    <div
      role="dialog"
      aria-label={`Chat con ${agentName}`}
      className="fixed inset-x-0 bottom-0 z-50 flex h-[85dvh] flex-col overflow-hidden rounded-t-3xl bg-white text-[#1d1d1f] shadow-2xl shadow-black/25 ring-1 ring-black/5 animate-in fade-in slide-in-from-bottom-4 sm:inset-x-auto sm:right-6 sm:bottom-24 sm:h-[600px] sm:max-h-[calc(100dvh-8rem)] sm:w-[380px] sm:rounded-3xl"
    >
      <header className="flex items-center gap-3 border-b border-black/5 bg-[#1d1d1f] px-4 py-3 text-white">
        <span className="flex size-9 items-center justify-center rounded-full bg-white/15">
          <Sparkles className="size-4.5" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold">{agentName}</span>
          <span className="flex items-center gap-1.5 text-xs text-white/70">
            <span className="size-1.5 rounded-full bg-[#30d158]" aria-hidden="true" />
            {humanAttending ? 'Te atiende un vendedor' : `Asistente virtual de ${storeName}`}
          </span>
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar chat"
          className="rounded-full p-1.5 text-white/80 hover:bg-white/10 hover:text-white"
        >
          <X className="size-5" />
        </button>
      </header>

      <div className="flex-1 space-y-2.5 overflow-y-auto px-4 py-4">
        <div className="flex flex-col items-start">
          <div className="max-w-[85%] rounded-2xl rounded-bl-md bg-[#f0f0f3] px-3.5 py-2 text-[14px] leading-snug">
            ¡Hola! Soy {agentName}, el asistente de {storeName}. Te ayudo con equipos disponibles, precios, el plan
            canje de tu iPhone, horarios y ubicación. ¿Qué estás buscando?
          </div>
        </div>
        {messages.map((message) => (
          <Bubble key={message.id} message={message} agentName={agentName} />
        ))}
        {pending ? (
          <>
            <Bubble
              message={{ id: 'pending', role: 'user', content: pending, createdAt: '' }}
              agentName={agentName}
            />
            {humanAttending ? null : (
              <div className="flex items-center gap-1 px-1 py-2" aria-label="Escribiendo">
                {[0, 150, 300].map((delay) => (
                  <span
                    key={delay}
                    className="size-2 animate-bounce rounded-full bg-[#86868b]"
                    style={{ animationDelay: `${delay}ms` }}
                  />
                ))}
              </div>
            )}
          </>
        ) : null}
        {empty ? (
          <div className="flex flex-wrap gap-2 pt-1">
            {QUICK_REPLIES.map((reply) => (
              <button
                key={reply}
                type="button"
                onClick={() => void send(reply)}
                className="rounded-full border border-[#0071e3]/30 px-3 py-1.5 text-left text-[13px] text-[#0071e3] hover:bg-[#0071e3]/5"
              >
                {reply}
              </button>
            ))}
          </div>
        ) : null}
        <div ref={bottomRef} />
      </div>

      {error ? <p className="px-4 pb-1 text-xs text-[#d70015]">{error}</p> : null}
      <form onSubmit={onSubmit} className="flex items-center gap-2 border-t border-black/5 px-3 py-3">
        <input
          ref={inputRef}
          value={text}
          onChange={(event) => setText(event.target.value)}
          maxLength={1000}
          placeholder="Escribí tu consulta…"
          aria-label="Mensaje"
          className="min-w-0 flex-1 rounded-full bg-[#f0f0f3] px-4 py-2.5 text-[15px] outline-none placeholder:text-[#86868b] focus:ring-2 focus:ring-[#0071e3]/40"
        />
        <button
          type="submit"
          disabled={!text.trim() || Boolean(pending)}
          aria-label="Enviar"
          className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#0071e3] text-white transition-opacity disabled:opacity-40"
        >
          <ArrowUp className="size-5" />
        </button>
      </form>
      <p className="flex items-center justify-center gap-1 pb-2.5 text-[11px] text-[#86868b]">
        Asistente con IA de PAMPA · puede equivocarse
        {whatsapp ? (
          <>
            {' · '}
            <a
              href={buildWhatsAppUrl(whatsapp, `Hola ${storeName}, tengo una consulta.`)}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#0071e3] hover:underline"
            >
              WhatsApp
            </a>
          </>
        ) : null}
      </p>
    </div>
  );
}

/**
 * Store help bubble. When the store has a PAMPA virtual assistant it opens a
 * chat with it (the conversation lands in the store's inbox, where a seller
 * can take over); otherwise it falls back to the WhatsApp link bubble.
 */
export function StoreAssistant({ slug }: { slug: string }) {
  const { catalog } = useCatalog();
  const { count } = useCart();
  const pathname = usePathname() ?? '';
  const [status, setStatus] = useState<StoreChatStatus | null>(null);
  const [open, setOpen] = useState(false);
  const [greeting, setGreeting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    storefrontService
      .getChat(slug)
      .then((result) => {
        if (!cancelled) setStatus(result);
      })
      .catch(() => {
        if (!cancelled) setStatus({ enabled: false, agentName: null });
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  const base = `/c/${slug}`;
  const hidden = pathname.startsWith(`${base}/carrito`) || pathname.startsWith(`${base}/checkout`);
  const onItemPage = pathname.startsWith(`${base}/producto/`) || pathname.startsWith(`${base}/equipo/`);
  const onHome = pathname === base || pathname === `${base}/`;
  const enabled = Boolean(status?.enabled);

  useEffect(() => {
    if (!enabled || hidden || open) return;
    if (window.sessionStorage.getItem(GREETING_DISMISSED_KEY)) return;
    const timer = window.setTimeout(() => setGreeting(true), GREETING_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [enabled, hidden, open]);

  if (!status) return null;
  if (!enabled) return <WhatsappBubble slug={slug} />;
  if (hidden) return null;

  const agentName = status.agentName ?? 'Asistente';
  const storeName = catalog?.displayName ?? 'la tienda';
  const whatsapp = normalizeWhatsappDigits(catalog?.whatsapp) ?? null;
  const lifted = onItemPage || (onHome && count > 0);

  function dismissGreeting() {
    setGreeting(false);
    window.sessionStorage.setItem(GREETING_DISMISSED_KEY, '1');
  }

  function openChat() {
    dismissGreeting();
    setOpen(true);
  }

  return (
    <>
      {open ? (
        <ChatPanel
          slug={slug}
          agentName={agentName}
          storeName={storeName}
          whatsapp={whatsapp}
          onClose={() => setOpen(false)}
        />
      ) : null}
      <div
        className={`fixed right-4 z-40 flex flex-col items-end gap-3 md:right-6 md:bottom-6 ${lifted ? 'bottom-24' : 'bottom-4'} ${open ? 'max-sm:hidden' : ''}`}
      >
        {greeting && !open ? (
          <div className="relative w-64 rounded-2xl bg-white p-4 pr-9 text-sm text-[#1d1d1f] shadow-xl shadow-black/15 ring-1 ring-black/5 animate-in fade-in slide-in-from-bottom-2">
            <button
              type="button"
              onClick={dismissGreeting}
              aria-label="Cerrar"
              className="absolute top-2 right-2 rounded-full p-1 text-[#86868b] hover:bg-black/5"
            >
              <X className="size-4" />
            </button>
            <p className="font-semibold">¿Te ayudo a elegir?</p>
            <p className="mt-1 text-[#6e6e73]">
              Preguntame por equipos, precios o cotizá tu iPhone usado. Respondo al instante.
            </p>
            <button
              type="button"
              onClick={openChat}
              className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#0071e3] px-4 py-2 text-sm font-medium text-white hover:bg-[#0077ed]"
            >
              <MessageCircle className="size-4" /> Chatear ahora
            </button>
          </div>
        ) : null}
        <button
          type="button"
          onClick={() => (open ? setOpen(false) : openChat())}
          aria-label={open ? 'Cerrar chat' : `Chatear con ${agentName}`}
          aria-expanded={open}
          className="flex size-14 items-center justify-center rounded-full bg-[#1d1d1f] text-white shadow-lg shadow-black/25 transition-transform hover:scale-105 active:scale-95"
        >
          {open ? <X className="size-6" /> : <MessageCircle className="size-7" />}
        </button>
      </div>
    </>
  );
}
