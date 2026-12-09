"use client";

import { useCallback, useEffect, useState } from "react";
import { MessageCircle } from "lucide-react";

import { inboxErrorMessage as errorMessage, WhatsappInbox } from "@/components/agents/whatsapp-inbox";
import { EmptyState, ErrorState, LoadingState } from "@/components/pampa-ui";
import { Button } from "@/components/ui/button";
import { useAuthSession } from "@/hooks/use-auth-session";
import {
  agentsInboxService,
  type InboxAgent,
  type InboxConversationSummary,
} from "@/services/agents/agents-inbox.service";

const LIST_REFRESH_MS = 20_000;

export default function WhatsappInboxPage() {
  const { user, loading: sessionLoading } = useAuthSession();
  const allowed = user?.permissions.includes("agents.inbox") ?? false;
  const [agents, setAgents] = useState<InboxAgent[] | null>(null);
  const [conversations, setConversations] = useState<InboxConversationSummary[]>([]);
  const [error, setError] = useState<string | null>(null);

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
    return <ErrorState title="Sin permiso" description="No tenés permiso para atender las conversaciones del asistente." />;
  }
  if (error && agents === null) {
    return <ErrorState description={error} action={<Button onClick={() => void load()}>Reintentar</Button>} />;
  }
  if (agents === null) return <LoadingState label="Cargando conversaciones" />;

  const connected = agents.some((agent) => agent.whatsappConnected || agent.webChat);
  const pending = conversations.filter((item) => item.needsHuman).length;

  return (
    <div className="flex h-[calc(100dvh-4rem)] min-w-0 flex-col gap-4 p-4 sm:p-6">
      <div>
        <h1 className="flex items-center gap-2 text-xl font-semibold sm:text-2xl">
          <MessageCircle className="size-6 text-primary" aria-hidden="true" />
          Asistente virtual
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Conversaciones del asistente con tus clientes por WhatsApp y por el chat de tu tienda online. Respondé vos
          cuando haga falta.
          {pending > 0 ? ` ${pending} ${pending === 1 ? "necesita" : "necesitan"} atención.` : ""}
        </p>
      </div>

      {!connected ? (
        <EmptyState
          icon={<MessageCircle className="size-6" aria-hidden="true" />}
          title="Tu asistente virtual todavía no está activo"
          description="El asistente atiende a tus clientes las 24 horas, por WhatsApp y por el chat de tu tienda online, con tu stock y tus precios. Escribile al equipo de PAMPA para activarlo."
        />
      ) : conversations.length === 0 ? (
        <EmptyState
          title="Todavía no hay conversaciones"
          description="Cuando un cliente escriba por WhatsApp o por el chat de tu tienda, la conversación aparece acá."
        />
      ) : (
        <WhatsappInbox api={agentsInboxService} conversations={conversations} onChanged={() => void load()} />
      )}
    </div>
  );
}
