"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  MessageCircle,
  Plus,
  Save,
  UserRound,
  Users,
} from "lucide-react";

import { EmptyState, ErrorState, LoadingState } from "@/components/pampa-ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { WhatsappInbox } from "@/components/agents/whatsapp-inbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import type { InboxConversationSummary } from "@/services/agents/agents-inbox.service";
import { ApiError } from "@/services/api";
import {
  type AgentKind,
  type WhatsappCheckResult,
  agentsAdminService,
  type AgentConfig,
  type AgentLead,
  type AgentSummary,
  type LeadStatus,
} from "@/services/platform-admin/agents-admin.service";
import {
  platformAdminService,
  type PlatformCompanyRow,
} from "@/services/platform-admin/platform-admin.service";

type Tab = "inbox" | "leads" | "config";

const tabs: { value: Tab; label: string }[] = [
  { value: "inbox", label: "Conversaciones" },
  { value: "leads", label: "Leads" },
  { value: "config", label: "Configuración" },
];

const leadStatusLabel: Record<LeadStatus, string> = {
  NEW: "Nuevo",
  CONTACTED: "Contactado",
  WON: "Ganado",
  LOST: "Perdido",
};

const selectClass =
  "h-9 rounded-md border border-input bg-background px-3 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function errorMessage(reason: unknown) {
  return reason instanceof ApiError
    ? reason.message
    : reason instanceof Error
      ? reason.message
      : "No se pudo completar la operación.";
}

function formatTime(value: string) {
  return new Date(value).toLocaleString("es-AR", {
    dateStyle: "short",
    timeStyle: "short",
  });
}

/** Company picker backed by the platform-admin company search. */
function CompanyPicker({
  value,
  onChange,
  allowNone = false,
}: {
  value: string | null;
  onChange: (id: string | null) => void;
  allowNone?: boolean;
}) {
  const [search, setSearch] = useState("");
  const [items, setItems] = useState<PlatformCompanyRow[]>([]);

  useEffect(() => {
    const timer = setTimeout(() => {
      platformAdminService
        .listCompanies({ search: search || undefined, limit: 50 })
        .then((page) => setItems(page.items))
        .catch(() => setItems([]));
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  return (
    <div className="flex flex-col gap-2 sm:flex-row">
      <Input
        placeholder="Buscar empresa…"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      <select
        className={cn(selectClass, "sm:min-w-64")}
        value={value ?? ""}
        onChange={(event) => onChange(event.target.value || null)}
      >
        <option value="">{allowNone ? "Ninguna" : "Elegí una empresa"}</option>
        {items.map((company) => (
          <option key={company.id} value={company.id}>
            {company.name}
          </option>
        ))}
      </select>
    </div>
  );
}

function CreateAgentCard({
  onCreated,
}: {
  onCreated: (agent: AgentConfig) => void;
}) {
  const [name, setName] = useState("Asistente de ventas");
  const [kind, setKind] = useState<AgentKind>("STORE");
  const [ownerCompanyId, setOwnerCompanyId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create() {
    if (!ownerCompanyId) return;
    setSaving(true);
    setError(null);
    try {
      onCreated(
        await agentsAdminService.create({ ownerCompanyId, name: name.trim(), kind }),
      );
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Nuevo agente</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-muted-foreground">
          La empresa dueña paga los créditos de PAMPA IA que consume el agente y
          necesita tener la IA habilitada.
        </p>
        <label className="block space-y-1.5 text-sm">
          <span className="font-medium">Tipo</span>
          <select
            className="h-9 w-full rounded-lg border border-border bg-card px-2.5 text-sm"
            value={kind}
            onChange={(event) => setKind(event.target.value as AgentKind)}
          >
            <option value="STORE">Tienda de un cliente (busca en su catálogo)</option>
            <option value="SALES">Ventas de PAMPA</option>
          </select>
        </label>
        <Input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Nombre del agente"
        />
        <CompanyPicker value={ownerCompanyId} onChange={setOwnerCompanyId} />
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        <Button
          onClick={() => void create()}
          disabled={!ownerCompanyId || name.trim().length < 2 || saving}
        >
          <Plus className="size-4" /> Crear agente
        </Button>
      </CardContent>
    </Card>
  );
}

const INBOX_REFRESH_MS = 10_000;

/** Real WhatsApp conversations of the agent, to read and answer by hand. */
function InboxTab({ agent }: { agent: AgentConfig }) {
  const api = useMemo(() => agentsAdminService.inbox(agent.id), [agent.id]);
  const [conversations, setConversations] = useState<InboxConversationSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setConversations(await api.list());
      setError(null);
    } catch (reason) {
      setError(errorMessage(reason));
    }
  }, [api]);

  useEffect(() => {
    const first = window.setTimeout(() => void load(), 0);
    const timer = window.setInterval(() => void load(), INBOX_REFRESH_MS);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [load]);

  if (conversations === null) {
    return error ? (
      <p className="text-sm text-destructive">{error}</p>
    ) : (
      <p className="text-sm text-muted-foreground">Cargando conversaciones…</p>
    );
  }

  const pending = conversations.filter((item) => item.needsHuman).length;

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        {agent.whatsappPhoneNumberId
          ? "Lo que la gente le escribe al número de WhatsApp del asistente. Se actualiza solo."
          : "El asistente no tiene un número de WhatsApp conectado (Configuración)."}
        {pending > 0 ? (
          <span className="ml-1 font-medium text-amber-600 dark:text-amber-400">
            {pending} {pending === 1 ? "pide" : "piden"} una persona.
          </span>
        ) : null}
      </p>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {conversations.length === 0 ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          Todavía nadie le escribió al asistente por WhatsApp.
        </p>
      ) : (
        <div className="flex h-[calc(100dvh-16rem)] min-h-[520px]">
          <WhatsappInbox api={api} conversations={conversations} onChanged={() => void load()} />
        </div>
      )}
    </div>
  );
}

function LeadRow({
  agentId,
  lead,
  onChanged,
}: {
  agentId: string;
  lead: AgentLead;
  onChanged: () => void;
}) {
  const [notes, setNotes] = useState(lead.notes ?? "");
  const [saving, setSaving] = useState(false);

  async function save(input: { status?: LeadStatus; notes?: string | null }) {
    setSaving(true);
    try {
      await agentsAdminService.updateLead(agentId, lead.id, input);
      onChanged();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardContent className="space-y-3 pt-6">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="font-medium">{lead.name ?? "Sin nombre"}</p>
            <p className="text-sm text-muted-foreground">
              {[lead.businessName, lead.vertical, lead.city]
                .filter(Boolean)
                .join(" · ") || "Sin datos del negocio"}
            </p>
          </div>
          <select
            className={selectClass}
            value={lead.status}
            disabled={saving}
            onChange={(event) =>
              void save({ status: event.target.value as LeadStatus })
            }
          >
            {Object.entries(leadStatusLabel).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        {lead.interest ? <p className="text-sm">{lead.interest}</p> : null}
        <p className="text-xs text-muted-foreground">
          {[
            lead.phone,
            lead.email,
            lead.channel === "SIMULATOR" ? "Simulador" : lead.contactKey,
          ]
            .filter(Boolean)
            .join(" · ")}{" "}
          · {formatTime(lead.createdAt)}
        </p>
        <div className="flex gap-2">
          <Input
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Notas internas"
            maxLength={2000}
          />
          <Button
            variant="outline"
            disabled={saving || notes === (lead.notes ?? "")}
            onClick={() => void save({ notes: notes.trim() || null })}
          >
            <Save className="size-4" />
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function LeadsTab({ agent }: { agent: AgentConfig }) {
  const [status, setStatus] = useState<LeadStatus | "ALL">("ALL");
  const [leads, setLeads] = useState<AgentLead[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setLeads(
        await agentsAdminService.leads(
          agent.id,
          status === "ALL" ? undefined : status,
        ),
      );
    } catch (reason) {
      setError(errorMessage(reason));
    }
  }, [agent.id, status]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {(["ALL", "NEW", "CONTACTED", "WON", "LOST"] as const).map((value) => (
          <Button
            key={value}
            size="sm"
            variant={status === value ? "default" : "outline"}
            onClick={() => setStatus(value)}
          >
            {value === "ALL" ? "Todos" : leadStatusLabel[value]}
          </Button>
        ))}
      </div>
      {error ? (
        <ErrorState
          title="No se pudieron cargar los leads"
          description={error}
        />
      ) : leads === null ? (
        <LoadingState />
      ) : leads.length === 0 ? (
        <EmptyState
          icon={<Users className="size-6" aria-hidden="true" />}
          title="Sin leads"
          description="Los datos que el agente capture en las charlas aparecen acá."
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {leads.map((lead) => (
            <LeadRow
              key={lead.id}
              agentId={agent.id}
              lead={lead}
              onChanged={() => void load()}
            />
          ))}
        </div>
      )}
    </div>
  );
}

const WEBHOOK_URL = `${(process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001").replace(/\/$/, "")}/webhooks/whatsapp`;

function ConfigTab({
  agent,
  onSaved,
}: {
  agent: AgentConfig;
  onSaved: (agent: AgentConfig) => void;
}) {
  const [name, setName] = useState(agent.name);
  const [isActive, setIsActive] = useState(agent.isActive);
  const [tone, setTone] = useState(agent.tone);
  const [knowledge, setKnowledge] = useState(agent.knowledge);
  const [demoCompanyId, setDemoCompanyId] = useState<string | null>(
    agent.demoCompany?.id ?? null,
  );
  const [whatsappPhoneNumberId, setWhatsappPhoneNumberId] = useState(
    agent.whatsappPhoneNumberId ?? "",
  );
  const [whatsappWabaId, setWhatsappWabaId] = useState(agent.whatsappWabaId ?? "");
  const [kind, setKind] = useState<AgentKind>(agent.kind);
  // Write-only secrets: empty = keep what is stored.
  const [accessToken, setAccessToken] = useState("");
  const [appSecret, setAppSecret] = useState("");
  const [checking, setChecking] = useState(false);
  const [check, setCheck] = useState<WhatsappCheckResult | null>(null);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function save() {
    setSaving(true);
    setMessage(null);
    try {
      onSaved(
        await agentsAdminService.update(agent.id, {
          name: name.trim(),
          isActive,
          tone,
          knowledge,
          demoCompanyId,
          whatsappPhoneNumberId: whatsappPhoneNumberId.trim() || null,
          whatsappWabaId: whatsappWabaId.trim() || null,
          kind,
          ...(accessToken.trim() ? { whatsappAccessToken: accessToken.trim() } : {}),
          ...(appSecret.trim() ? { whatsappAppSecret: appSecret.trim() } : {}),
        }),
      );
      setAccessToken("");
      setAppSecret("");
      setMessage("Cambios guardados.");
    } catch (reason) {
      setMessage(errorMessage(reason));
    } finally {
      setSaving(false);
    }
  }

  async function clearSecret(field: "whatsappAccessToken" | "whatsappAppSecret") {
    setSaving(true);
    setMessage(null);
    try {
      onSaved(await agentsAdminService.update(agent.id, { [field]: null }));
      setMessage("Se volvió a la credencial global de PAMPA.");
    } catch (reason) {
      setMessage(errorMessage(reason));
    } finally {
      setSaving(false);
    }
  }

  async function runCheck() {
    setChecking(true);
    setCheck(null);
    setCheckError(null);
    try {
      setCheck(await agentsAdminService.checkWhatsapp(agent.id));
    } catch (reason) {
      setCheckError(errorMessage(reason));
    } finally {
      setChecking(false);
    }
  }

  return (
    <Card>
      <CardContent className="space-y-5 pt-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-1.5 text-sm">
            <span className="font-medium">Tipo</span>
            <select
              className="h-9 w-full rounded-lg border border-border bg-card px-2.5 text-sm"
              value={kind}
              onChange={(event) => setKind(event.target.value as AgentKind)}
            >
              <option value="STORE">Tienda de un cliente (busca en su catálogo)</option>
              <option value="SALES">Ventas de PAMPA</option>
            </select>
          </label>
          <span className="hidden sm:block" />
          <label className="space-y-1.5 text-sm">
            <span className="font-medium">Nombre</span>
            <Input
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={80}
            />
          </label>
          <label className="flex items-center gap-2 pt-7 text-sm">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(event) => setIsActive(event.target.checked)}
            />
            Agente activo
          </label>
        </div>
        <p className="text-sm text-muted-foreground">
          Empresa dueña (paga los créditos):{" "}
          <span className="font-medium text-foreground">
            {agent.ownerCompany.name}
          </span>
        </p>
        <label className="block space-y-1.5 text-sm">
          <span className="font-medium">Tono</span>
          <Textarea
            value={tone}
            onChange={(event) => setTone(event.target.value)}
            rows={3}
            maxLength={1000}
          />
        </label>
        <label className="block space-y-1.5 text-sm">
          <span className="font-medium">Conocimiento</span>
          <span className="block text-muted-foreground">
            Lo único que el agente sabe del negocio: funciones, precios, cómo
            empezar. Lo que no esté acá, no lo inventa.
          </span>
          <Textarea
            value={knowledge}
            onChange={(event) => setKnowledge(event.target.value)}
            rows={16}
            maxLength={20000}
          />
        </label>
        <fieldset className="space-y-4 rounded-lg border border-border p-4">
          <legend className="px-1 text-sm font-medium">WhatsApp</legend>
          <p className="text-sm text-muted-foreground">
            Datos de la app de Meta del cliente (guía de alta, pasos 3 y 4). Sin
            token ni clave propios, el agente usa los de PAMPA. Webhook a cargar en
            su app: <code className="break-all text-foreground">{WEBHOOK_URL}</code>{" "}
            con el mismo token de verificación que la app de PAMPA (variable
            WHATSAPP_VERIFY_TOKEN de Railway), campo <code>messages</code>.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1.5 text-sm">
              <span className="font-medium">Phone Number ID</span>
              <Input
                value={whatsappPhoneNumberId}
                onChange={(event) =>
                  setWhatsappPhoneNumberId(event.target.value.replace(/\D/g, ""))
                }
                placeholder="Vacío = sin WhatsApp"
                inputMode="numeric"
                maxLength={40}
              />
            </label>
            <label className="space-y-1.5 text-sm">
              <span className="font-medium">WABA ID</span>
              <Input
                value={whatsappWabaId}
                onChange={(event) =>
                  setWhatsappWabaId(event.target.value.replace(/\D/g, ""))
                }
                placeholder="Cuenta de WhatsApp Business"
                inputMode="numeric"
                maxLength={40}
              />
            </label>
            <label className="space-y-1.5 text-sm">
              <span className="font-medium">Token permanente</span>
              <Input
                type="password"
                autoComplete="off"
                value={accessToken}
                onChange={(event) => setAccessToken(event.target.value)}
                placeholder={
                  agent.hasOwnAccessToken ? "Guardado (escribí para reemplazar)" : "Usa el de PAMPA"
                }
              />
              {agent.hasOwnAccessToken ? (
                <button
                  type="button"
                  className="text-xs text-muted-foreground underline"
                  onClick={() => void clearSecret("whatsappAccessToken")}
                  disabled={saving}
                >
                  Quitar token propio
                </button>
              ) : null}
            </label>
            <label className="space-y-1.5 text-sm">
              <span className="font-medium">Clave secreta de la app</span>
              <Input
                type="password"
                autoComplete="off"
                value={appSecret}
                onChange={(event) => setAppSecret(event.target.value)}
                placeholder={
                  agent.hasOwnAppSecret ? "Guardada (escribí para reemplazar)" : "Usa la de PAMPA"
                }
              />
              {agent.hasOwnAppSecret ? (
                <button
                  type="button"
                  className="text-xs text-muted-foreground underline"
                  onClick={() => void clearSecret("whatsappAppSecret")}
                  disabled={saving}
                >
                  Quitar clave propia
                </button>
              ) : null}
            </label>
          </div>
          <div className="space-y-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => void runCheck()}
              disabled={checking || !agent.whatsappPhoneNumberId}
            >
              <CheckCircle2 className="size-4" />
              {checking ? "Verificando…" : "Verificar conexión"}
            </Button>
            <p className="text-xs text-muted-foreground">
              Guardá antes de verificar. Consulta el número en Meta con el token
              del agente y, con WABA ID, suscribe la app al webhook.
            </p>
            {checkError ? <p className="text-sm text-destructive">{checkError}</p> : null}
            {check ? (
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-lg bg-secondary p-3 text-sm">
                <dt className="text-muted-foreground">Número</dt>
                <dd>{check.displayPhoneNumber ?? "—"}</dd>
                <dt className="text-muted-foreground">Nombre visible</dt>
                <dd>
                  {check.verifiedName ?? "—"}
                  {check.nameStatus ? ` (${check.nameStatus})` : ""}
                </dd>
                <dt className="text-muted-foreground">Calidad</dt>
                <dd>{check.qualityRating ?? "—"}</dd>
                <dt className="text-muted-foreground">Webhook</dt>
                <dd>{check.subscribed ? "App suscripta a la WABA" : "Sin WABA ID: no se suscribió"}</dd>
                <dt className="text-muted-foreground">Credenciales</dt>
                <dd>{check.usingOwnCredentials ? "Del cliente" : "De PAMPA"}</dd>
              </dl>
            ) : null}
          </div>
        </fieldset>
        <div className="space-y-1.5 text-sm">
          <span className="font-medium">
            Empresa demo (modo DEMO, próxima etapa)
          </span>
          {agent.demoCompany ? (
            <p className="text-muted-foreground">
              Actual: {agent.demoCompany.name}
            </p>
          ) : null}
          <CompanyPicker
            value={demoCompanyId}
            onChange={setDemoCompanyId}
            allowNone
          />
        </div>
        <div className="flex items-center gap-3">
          <Button
            onClick={() => void save()}
            disabled={saving || name.trim().length < 2}
          >
            <Save className="size-4" /> Guardar
          </Button>
          {message ? (
            <span className="text-sm text-muted-foreground">{message}</span>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}

export default function AdminAgentsPage() {
  const [agents, setAgents] = useState<AgentSummary[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("inbox");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (select?: string) => {
    setError(null);
    try {
      const list = await agentsAdminService.list();
      setAgents(list);
      setSelectedId((current) => select ?? current ?? list[0]?.id ?? null);
    } catch (reason) {
      setError(errorMessage(reason));
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const selected = agents?.find((agent) => agent.id === selectedId) ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <MessageCircle className="size-6" /> Agentes
          </h1>
          <p className="text-sm text-muted-foreground">
            Agentes de WhatsApp con PAMPA IA: conversaciones, leads y configuración.
          </p>
        </div>
        <div className="flex gap-2">
          {agents && agents.length > 0 ? (
            <select
              className={selectClass}
              value={selectedId ?? ""}
              onChange={(event) => {
                setSelectedId(event.target.value);
                setCreating(false);
              }}
            >
              {agents.map((agent) => (
                <option key={agent.id} value={agent.id}>
                  {agent.name} · {agent.ownerCompany.name}
                </option>
              ))}
            </select>
          ) : null}
          <Button
            variant="outline"
            onClick={() => setCreating((value) => !value)}
          >
            <Plus className="size-4" /> Agente
          </Button>
        </div>
      </div>

      {error ? (
        <ErrorState
          title="No se pudieron cargar los agentes"
          description={error}
        />
      ) : agents === null ? (
        <LoadingState />
      ) : creating || agents.length === 0 ? (
        <CreateAgentCard
          onCreated={(agent) => {
            setCreating(false);
            void load(agent.id);
          }}
        />
      ) : selected ? (
        <>
          <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
            <Badge variant={selected.isActive ? "success" : "neutral"}>
              {selected.isActive ? "Activo" : "Inactivo"}
            </Badge>
            <span className="flex items-center gap-1">
              <UserRound className="size-4" /> {selected.ownerCompany.name}
            </span>
            <span>{selected.conversations} conversaciones</span>
            <span>{selected.leads} leads</span>
          </div>
          <div className="flex gap-1 border-b">
            {tabs.map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => setTab(item.value)}
                className={cn(
                  "-mb-px border-b-2 px-4 py-2 text-sm font-medium transition-colors",
                  tab === item.value
                    ? "border-primary text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
          {tab === "inbox" ? (
            <InboxTab key={selected.id} agent={selected} />
          ) : null}
          {tab === "leads" ? (
            <LeadsTab key={selected.id} agent={selected} />
          ) : null}
          {tab === "config" ? (
            <ConfigTab
              key={`${selected.id}-${selected.updatedAt}`}
              agent={selected}
              onSaved={() => void load()}
            />
          ) : null}
        </>
      ) : null}
    </div>
  );
}
