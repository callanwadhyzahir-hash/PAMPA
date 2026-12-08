"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowLeft, Bot, CheckCheck, MessageCircle, Pause, Play, Send, UserRound } from "lucide-react";

import { EmptyState, ErrorState, LoadingState } from "@/components/pampa-ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useAuthSession } from "@/hooks/use-auth-session";
import { cn } from "@/lib/utils";
import { ApiError } from "@/services/api";
import {
  agentsInboxService,
  type InboxAgent,
  type InboxConversation,
  type InboxConversationSummary,
} from "@/services/agents/agents-inbox.service";

const LIST_REFRESH_MS = 20_000;
const CHAT_REFRESH_MS = 8_000;

function errorMessage(reason: unknown) {
  return reason instanceof ApiError
    ? reason.message
    : reason instanceof Error
      ? reason.message
      : "Ocurrió un error inesperado.";
}

function formatPhone(contactKey: string) {
  return contactKey.startsWith("+") ? contactKey : `+${contactKey}`;
}

function formatWhen(value: string) {
  const date = new Date(value);
  const sameDay = date.toDateString() === new Date().toDateString();
  return sameDay
    ? date.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" })
    : date.toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit" });
}

function ConversationRow({
  item,
  active,
  onOpen,
}: {
  item: InboxConversationSummary;
  active: boolean;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        "flex w-full flex-col gap-1 border-b border-border px-4 py-3 text-left transition-colors hover:bg-secondary",
        active && "bg-secondary",
      )}
    >
      <span className="flex items-center gap-2">
        <span className="min-w-0 flex-1 truncate text-sm font-medium">
          {item.contactName ?? formatPhone(item.contactKey)}
        </span>
        <span className="shrink-0 text-xs text-muted-foreground">{formatWhen(item.lastMessageAt)}</span>
      </span>
      {item.lastMessage ? (
        <span className="line-clamp-2 text-xs text-muted-foreground">
          {item.lastMessage.role === "user" ? "" : item.lastMessage.role === "human" ? "Vos: " : "Bot: "}
          {item.lastMessage.preview}
        </span>
      ) : null}
      <span className="flex flex-wrap gap-1.5">
        {item.needsHuman ? <Badge variant="warning">Necesita atención</Badge> : null}
        {item.botPaused ? <Badge variant="info">Atiende una persona</Badge> : null}
        {item.lead?.interest ? (
          <span className="truncate text-xs text-muted-foreground">Busca: {item.lead.interest}</span>
        ) : null}
      </span>
    </button>
  );
}

function ChatPanel({
  conversationId,
  onBack,
  onChanged,
}: {
  conversationId: string;
  onBack: () => void;
  onChanged: () => void;
}) {
  const [conversation, setConversation] = useState<InboxConversation | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      setConversation(await agentsInboxService.conversation(conversationId));
      setError(null);
    } catch (reason) {
      setError(errorMessage(reason));
    }
  }, [conversationId]);

  useEffect(() => {
    const first = window.setTimeout(() => void load(), 0);
    const timer = window.setInterval(() => void load(), CHAT_REFRESH_MS);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [load]);

  const messageCount = conversation?.messages.length ?? 0;
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messageCount]);

  async function act(run: () => Promise<InboxConversation>) {
    setBusy(true);
    setError(null);
    try {
      setConversation(await run());
      onChanged();
      return true;
    } catch (reason) {
      setError(errorMessage(reason));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function send(event: FormEvent) {
    event.preventDefault();
    const body = text.trim();
    if (!body) return;
    if (await act(() => agentsInboxService.reply(conversationId, body))) setText("");
  }

  if (!conversation) {
    return error ? <ErrorState description={error} /> : <LoadingState label="Cargando conversación" />;
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-2.5 sm:px-4">
        <Button type="button" variant="ghost" size="sm" className="lg:hidden" onClick={onBack} aria-label="Volver">
          <ArrowLeft className="size-4" />
        </Button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">
            {conversation.contactName ?? formatPhone(conversation.contactKey)}
          </p>
          <p className="truncate text-xs text-muted-foreground">{formatPhone(conversation.contactKey)}</p>
        </div>
        {conversation.needsHuman ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => void act(() => agentsInboxService.update(conversationId, { needsHuman: false }))}
          >
            <CheckCheck className="size-4" />
            <span className="hidden sm:inline">Marcar atendida</span>
          </Button>
        ) : null}
        <Button
          type="button"
          variant={conversation.botPaused ? "lime" : "outline"}
          size="sm"
          disabled={busy}
          onClick={() =>
            void act(() => agentsInboxService.update(conversationId, { botPaused: !conversation.botPaused }))
          }
        >
          {conversation.botPaused ? <Play className="size-4" /> : <Pause className="size-4" />}
          {conversation.botPaused ? "Reactivar bot" : "Pausar bot"}
        </Button>
      </div>

      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto bg-[#efeae2] p-3 sm:p-4 dark:bg-zinc-900">
        {conversation.messages.map((message) => {
          const mine = message.role !== "user";
          return (
            <div key={message.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
              <div
                className={cn(
                  "max-w-[85%] rounded-lg px-3 py-2 text-sm whitespace-pre-wrap text-zinc-900 shadow-sm sm:max-w-[70%]",
                  message.role === "user" && "bg-white",
                  message.role === "assistant" && "bg-[#d9fdd3]",
                  message.role === "human" && "bg-[#cfe9ff]",
                )}
              >
                {mine ? (
                  <span className="mb-0.5 flex items-center gap-1 text-[11px] font-medium text-zinc-600">
                    {message.role === "assistant" ? (
                      <>
                        <Bot className="size-3" /> Bot
                      </>
                    ) : (
                      <>
                        <UserRound className="size-3" /> Equipo
                      </>
                    )}
                  </span>
                ) : null}
                {message.content}
                <span className="mt-1 block text-right text-[10px] text-zinc-500">{formatWhen(message.createdAt)}</span>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      <form onSubmit={send} className="space-y-2 border-t border-border p-3">
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        {conversation.canReply ? (
          <>
            <div className="flex items-end gap-2">
              <Textarea
                value={text}
                onChange={(event) => setText(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    event.currentTarget.form?.requestSubmit();
                  }
                }}
                rows={2}
                maxLength={4000}
                placeholder="Escribí tu respuesta…"
                className="min-h-0 flex-1 resize-none"
              />
              <Button type="submit" variant="lime" disabled={busy || !text.trim()} aria-label="Enviar">
                <Send className="size-4" />
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Al responder, el bot se pausa en esta conversación hasta que lo reactives.
            </p>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">
            Pasaron más de 24 horas desde el último mensaje del cliente. WhatsApp no permite escribirle hasta que
            vuelva a escribir.
          </p>
        )}
      </form>
    </div>
  );
}

export default function WhatsappInboxPage() {
  const { user, loading: sessionLoading } = useAuthSession();
  const allowed = user?.permissions.includes("agents.inbox") ?? false;
  const [agents, setAgents] = useState<InboxAgent[] | null>(null);
  const [conversations, setConversations] = useState<InboxConversationSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const result = await agentsInboxService.overview();
      setAgents(result.agents);
      setConversations(result.conversations);
      setError(null);
    } catch (reason) {
      setError(errorMessage(reason));
    }
  }, []);

  useEffect(() => {
    if (sessionLoading || !allowed) return;
    const first = window.setTimeout(() => void load(), 0);
    const timer = window.setInterval(() => void load(), LIST_REFRESH_MS);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [sessionLoading, allowed, load]);

  if (sessionLoading) return <LoadingState label="Cargando" />;
  if (!allowed) {
    return <ErrorState title="Sin permiso" description="No tenés permiso para atender WhatsApp." />;
  }
  if (error && agents === null) {
    return <ErrorState description={error} action={<Button onClick={() => void load()}>Reintentar</Button>} />;
  }
  if (agents === null) return <LoadingState label="Cargando conversaciones" />;

  const connected = agents.some((agent) => agent.whatsappConnected);
  const pending = conversations.filter((item) => item.needsHuman).length;

  return (
    <div className="flex h-[calc(100dvh-4rem)] flex-col gap-4 p-4 sm:p-6">
      <div>
        <h1 className="flex items-center gap-2 text-xl font-semibold sm:text-2xl">
          <MessageCircle className="size-6 text-primary" aria-hidden="true" />
          WhatsApp
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Conversaciones del asistente con tus clientes. Respondé vos cuando haga falta.
          {pending > 0 ? ` ${pending} ${pending === 1 ? "necesita" : "necesitan"} atención.` : ""}
        </p>
      </div>

      {!connected ? (
        <EmptyState
          icon={<MessageCircle className="size-6" aria-hidden="true" />}
          title="Tu WhatsApp todavía no está conectado"
          description="El asistente atiende a tus clientes desde tu número de WhatsApp las 24 horas, con tu stock y tus precios. Escribile al equipo de PAMPA para activarlo."
        />
      ) : conversations.length === 0 ? (
        <EmptyState
          title="Todavía no hay conversaciones"
          description="Cuando un cliente le escriba a tu número, la conversación aparece acá."
        />
      ) : (
        <div className="grid min-h-0 flex-1 overflow-hidden rounded-lg border border-border bg-card lg:grid-cols-[340px_1fr]">
          <div className={cn("min-h-0 overflow-y-auto lg:border-r lg:border-border", selectedId && "hidden lg:block")}>
            {conversations.map((item) => (
              <ConversationRow
                key={item.id}
                item={item}
                active={item.id === selectedId}
                onOpen={() => setSelectedId(item.id)}
              />
            ))}
          </div>
          <div className={cn("min-h-0", !selectedId && "hidden lg:block")}>
            {selectedId ? (
              <ChatPanel
                key={selectedId}
                conversationId={selectedId}
                onBack={() => setSelectedId(null)}
                onChanged={() => void load()}
              />
            ) : (
              <div className="flex h-full items-center justify-center p-6 text-sm text-muted-foreground">
                Elegí una conversación.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
