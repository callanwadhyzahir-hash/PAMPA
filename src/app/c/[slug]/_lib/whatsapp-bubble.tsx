'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { X } from 'lucide-react';

import { buildWhatsAppUrl, normalizeWhatsappDigits } from '@/lib/whatsapp';

import { useCart } from './cart-context';
import { useCatalog } from './catalog-context';

const GREETING_DELAY_MS = 5000;
const GREETING_DISMISSED_KEY = 'pampa-store-wa-greeting-dismissed';

function WhatsappGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true" fill="currentColor">
      <path d="M16.04 3C8.86 3 3.03 8.82 3.03 16c0 2.29.6 4.53 1.74 6.5L3 29l6.68-1.75A12.95 12.95 0 0 0 16.04 29C23.2 29 29 23.18 29 16S23.2 3 16.04 3Zm0 23.8c-2 0-3.94-.54-5.63-1.55l-.4-.24-3.97 1.04 1.06-3.87-.26-.4A10.76 10.76 0 0 1 5.2 16c0-5.97 4.86-10.83 10.84-10.83 5.97 0 10.8 4.86 10.8 10.83 0 5.98-4.84 10.8-10.8 10.8Zm5.93-8.1c-.33-.16-1.93-.95-2.23-1.06-.3-.11-.52-.16-.73.17-.22.32-.84 1.05-1.03 1.27-.19.22-.38.24-.7.08-.33-.16-1.38-.51-2.62-1.62-.97-.87-1.62-1.93-1.81-2.26-.19-.32-.02-.5.14-.66.15-.15.33-.38.49-.57.16-.19.22-.32.33-.54.1-.22.05-.4-.03-.57-.08-.16-.73-1.76-1-2.41-.26-.63-.53-.55-.73-.56h-.62c-.22 0-.57.08-.87.4-.3.33-1.14 1.12-1.14 2.72s1.17 3.16 1.33 3.38c.16.22 2.3 3.5 5.56 4.91.78.34 1.39.54 1.86.69.78.25 1.49.21 2.05.13.63-.09 1.93-.79 2.2-1.55.27-.76.27-1.42.19-1.55-.08-.14-.3-.22-.63-.38Z" />
    </svg>
  );
}

/**
 * Floating WhatsApp bubble that opens a chat with the store's seller. Shown
 * only when the store has a WhatsApp number. On a product page the message
 * carries the page link, so the seller knows what the buyer is looking at.
 * Hidden on cart and checkout, where the pay button lives at the bottom.
 */
export function WhatsappBubble({ slug }: { slug: string }) {
  const { catalog } = useCatalog();
  const { count } = useCart();
  const pathname = usePathname() ?? '';
  const [greeting, setGreeting] = useState(false);
  const whatsapp = normalizeWhatsappDigits(catalog?.whatsapp);

  const base = `/c/${slug}`;
  const hidden = pathname.startsWith(`${base}/carrito`) || pathname.startsWith(`${base}/checkout`);
  const onItemPage = pathname.startsWith(`${base}/producto/`) || pathname.startsWith(`${base}/equipo/`);
  const onHome = pathname === base || pathname === `${base}/`;

  useEffect(() => {
    if (!whatsapp || hidden) return;
    if (window.sessionStorage.getItem(GREETING_DISMISSED_KEY)) return;
    const timer = window.setTimeout(() => setGreeting(true), GREETING_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [whatsapp, hidden]);

  if (!whatsapp || hidden) return null;

  function dismissGreeting() {
    setGreeting(false);
    window.sessionStorage.setItem(GREETING_DISMISSED_KEY, '1');
  }

  function chatUrl() {
    const store = catalog?.displayName ?? '';
    const message = onItemPage
      ? `Hola ${store}, quiero consultar por esto: ${window.location.href}`
      : `Hola ${store}, tengo una consulta.`;
    return buildWhatsAppUrl(whatsapp!, message);
  }

  // Below md, sit above the bottom bars shown on item pages and on the home page with a cart.
  const lifted = onItemPage || (onHome && count > 0);

  return (
    <div
      className={`fixed right-4 z-40 flex flex-col items-end gap-3 md:right-6 md:bottom-6 ${lifted ? 'bottom-24' : 'bottom-4'}`}
    >
      {greeting ? (
        <div className="relative w-64 rounded-2xl bg-white p-4 pr-9 text-sm text-[#111b21] shadow-xl shadow-black/15 ring-1 ring-black/5 animate-in fade-in slide-in-from-bottom-2">
          <button
            type="button"
            onClick={dismissGreeting}
            aria-label="Cerrar"
            className="absolute top-2 right-2 rounded-full p-1 text-[#667781] hover:bg-black/5"
          >
            <X className="size-4" />
          </button>
          <p className="font-semibold">¿Tenés alguna consulta?</p>
          <p className="mt-1 text-[#54656f]">Escribinos por WhatsApp y te responde un vendedor.</p>
          <a
            href={chatUrl()}
            onClick={(event) => {
              event.currentTarget.href = chatUrl();
              dismissGreeting();
            }}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#25d366] px-4 py-2 text-sm font-medium text-white hover:bg-[#1ebe5b]"
          >
            <WhatsappGlyph className="size-4" /> Chatear ahora
          </a>
        </div>
      ) : null}
      <a
        href={`https://wa.me/${whatsapp}`}
        onClick={(event) => {
          // Built on click so it carries the page the buyer is on right now.
          event.currentTarget.href = chatUrl();
          dismissGreeting();
        }}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Hablar con un vendedor por WhatsApp"
        className="group flex size-14 items-center justify-center rounded-full bg-[#25d366] text-white shadow-lg shadow-black/20 transition-transform hover:scale-105 active:scale-95"
      >
        <WhatsappGlyph className="size-8" />
      </a>
    </div>
  );
}
