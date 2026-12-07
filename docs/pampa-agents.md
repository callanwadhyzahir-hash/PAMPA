# PAMPA — Agentes conversacionales (WhatsApp)

Estado: **Parte A** (motor + simulador + leads) y **Parte C** (canal WhatsApp Cloud API) hechas. Purga a 90 días activa (`AgentRetentionService`, cada 6 h; los leads se conservan). Parte B (modo DEMO) pendiente.

## Idea

Un motor único, independiente del canal. `AgentEngineService.handleIncoming()` recibe `{ agentId, channel, contactKey, text }`, carga el historial, llama a `AiGatewayService.agentChat()` y guarda el intercambio. El simulador del panel admin lo usa hoy; el webhook de WhatsApp lo va a usar sin cambios en el motor.

## Tablas

| Tabla | Contenido |
|---|---|
| `agent` | Config: empresa dueña (paga créditos), nombre, tono, conocimiento, empresa demo, activo |
| `agent_conversation` | Una por (agente, canal, contacto). Modo `SALES`/`DEMO`, `needs_human` |
| `agent_message` | Historial `user`/`assistant`. **Única conversación que PAMPA persiste**; retención 90 días (purga en Parte B) |
| `agent_lead` | Un lead por conversación; estado `NEW / CONTACTED / WON / LOST` y notas internas |

## Seguridad y costos

- Toda llamada al modelo pasa por `AiGatewayService.agentChat()`: requiere la IA habilitada en la empresa dueña, reserva cuota para el peor caso, un solo `settle`, ledger con `operation = 'agent_chat'` y `user_id` nulo (el ledger nunca guarda texto), auditoría `AI_REQUEST` / `AI_TOOL_CALLED`.
- Rate limit: `agent.chat.company` (mismo límite por empresa que PAMPA IA) y `agent.chat.contact` (10/min por contacto).
- Las tools del agente (`capture_lead`, `request_human`) **no** están en `AiToolRegistry`: escriben solo en las tablas del módulo de agentes, nunca en el ERP, y no reciben ningún `SecurityContext` de usuario. El gateway rechaza cualquier tool que no le haya pasado el motor (`TOOL_NOT_FOUND`) y limpia `company_id`/`user_id` de los argumentos.
- El prompt base (`agent-system-prompt.ts`) va siempre antes del tono y el conocimiento configurables, así un texto de conocimiento no puede pisar las reglas: no inventar precios ni funciones, pedir datos de a poco, derivar a una persona.

## Endpoints (Platform Admin, `PlatformAdminGuard`)

`/platform-admin/agents`: `GET`, `POST` · `/:id`: `GET`, `PATCH` · `/:id/simulator/messages`: `POST` · `/:id/conversations`: `GET` · `/:id/conversations/:cid/messages`: `GET` · `/:id/conversations/:cid`: `DELETE` · `/:id/leads`: `GET` · `/:id/leads/:leadId`: `PATCH`.

Frontend: `/admin/agents` (simulador estilo WhatsApp, leads, configuración).

## Canal WhatsApp (Parte C)

- Webhook público `GET/POST /webhooks/whatsapp` (`WhatsappWebhookController`). `GET` = handshake con `WHATSAPP_VERIFY_TOKEN`; `POST` exige `X-Hub-Signature-256` (HMAC del raw body con `WHATSAPP_APP_SECRET`; `main.ts` usa `rawBody: true`), responde 200 al instante y procesa después.
- El agente se elige por `agent.whatsapp_phone_number_id` (se carga en `/admin/agents` → Configuración). El contacto es el `wa_id`.
- Dedupe: el mensaje entrante se guarda con `external_id` (wamid, único) **antes** de llamar a la IA; un reintento de Meta choca con el índice y no se responde dos veces.
- Envío por Graph API con `WHATSAPP_ACCESS_TOKEN` (token permanente de usuario del sistema). Argentina: el `wa_id` 549… se envía como 54… (sin el 9). Media/audio → respuesta pidiendo texto; si la IA falla → mensaje de respaldo.
- Variables en Railway: `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET`, `WHATSAPP_ACCESS_TOKEN`, opcional `WHATSAPP_GRAPH_VERSION` (default v25.0).

## Meta / WhatsApp

App de Meta "PAMPA Agent" (id 1659691895632973), número de prueba +1 555 632 4849 (Phone Number ID 1543148082204989, WABA 1164505492699698). Envíos bloqueados (error 131031, `BUSINESS_VERIFICATION_NEEDED`) hasta verificar el portfolio comercial, que requiere el alta en ARCA. El token permanente va como variable de entorno en Railway, nunca en el repo.
