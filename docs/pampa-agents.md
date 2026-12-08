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

## Agentes para clientes (multi-tenant, migración 20261213000000)

- `agent.kind`: `SALES` (bot comercial de PAMPA, captura leads) o `STORE` (bot de la tienda de un cliente). Un `STORE` suma la tool `search_catalog` (`AgentCatalogService`): lee la tienda pública del dueño vía `StorefrontService` (mismos precios con IVA, misma escala de disponibilidad, nunca cantidades) y devuelve links `/c/{slug}/producto|equipo/{id}`. Tienda apagada → `STORE_DISABLED`.
- Credenciales por agente: cada cliente usa **su propia app de Meta** (sin Tech Provider). `whatsapp_access_token_enc` y `whatsapp_app_secret_enc` se cifran con AES-256-GCM (`AgentSecretCipher`, env `AGENTS_ENCRYPTION_KEY`, ≥32 caracteres). Sin credenciales propias el agente usa `WHATSAPP_ACCESS_TOKEN` / `WHATSAPP_APP_SECRET` globales (bot de PAMPA). Nunca se devuelven: la API solo expone `hasOwnAccessToken` / `hasOwnAppSecret`.
- Webhook único `POST /webhooks/whatsapp` para todas las apps: la firma se valida contra la clave global y las de los agentes cuyos `phone_number_id` aparecen en el body. El token de verificación (`WHATSAPP_VERIFY_TOKEN`) es el mismo para todas las apps.
- `POST /platform-admin/agents/:id/whatsapp/check`: lee el número en Meta con el token del agente y, con `whatsapp_waba_id`, suscribe la app a la WABA (`/{waba}/subscribed_apps`).
- Bandeja del cliente (`/dashboard/whatsapp`, permiso `agents.inbox`: dueño, admin, gerente, vendedor): `GET /agents/inbox`, `GET /agents/inbox/conversations/:id`, `POST …/reply`, `PATCH …` (`botPaused`, `needsHuman`). Responder a mano guarda el mensaje con rol `human`, pausa el bot en esa conversación (`agent_conversation.bot_paused`) y limpia `needs_human`. Con el bot pausado, los mensajes entrantes se guardan, no se responden y vuelven a marcar `needs_human`. Solo se puede responder dentro de las 24 h desde `last_user_message_at` (regla de WhatsApp sin plantillas).
- Alta de un cliente: guía para el cliente en Claude Docs ("Guía: conectar tu WhatsApp al asistente de PAMPA"); en `/admin/agents` se crea el agente `STORE` con la empresa del cliente como dueña (paga los créditos de PAMPA IA), se cargan Phone Number ID, WABA ID, token y clave, y se usa "Verificar conexión".

## Chat web de la tienda (canal `WEB`)

- Si la empresa tiene un agente `STORE` activo, la burbuja de su tienda (`/c/[slug]`) abre un chat con ese agente en vez del link de WhatsApp (`src/app/c/[slug]/_lib/store-chat.tsx`).
- Endpoints públicos: `GET storefront/:slug/chat` (estado), `GET|POST storefront/:slug/chat/messages` (`session` = id aleatorio del navegador; contact_key `web:<session>`). Límite: 30 mensajes / 10 min por IP, más los límites del gateway.
- Si el agente falla (cuota IA, proveedor), el visitante recibe un mensaje de derivación y la conversación queda "necesita atención".
- Las conversaciones web aparecen en `/dashboard/whatsapp` ("Asistente virtual") con la etiqueta "Chat tienda"; la respuesta manual se guarda y el widget la muestra (polling cada 5 s). Sin ventana de 24 h.
- Tool `quote_trade_in` (agentes STORE): cotiza el plan canje con la misma lógica que `/c/[slug]/plan-canje`.
