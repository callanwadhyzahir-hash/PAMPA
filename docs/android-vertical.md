# Vertical Android — servicio técnico

Locales que reparan celulares Android y venden equipos y accesorios. Rubro `ANDROID` en `company.business_vertical`.

## Sprint 1 (2026-12-11): servicio técnico

### Alta de cuenta
- El cuestionario ofrece **Android** junto a Apple y Otro rubro.
- Android no pregunta actividad ni canal: se asume que todos reparan y venden al público. El perfil se completa en el servidor
  (`normalizeBusinessProfile`: `SALES_AND_REPAIR` + `RETAIL`). Solo se pregunta plan canje y moneda.

### Investigación de competencia (RepairDesk, RepairShopr, plantillas de talleres)
Lo que hacen los mejores y adoptamos:
- Checklist pre-reparación hecho con el cliente presente, con estado por función (funciona / falla / sin probar).
- Código o **patrón** de desbloqueo guardado en la orden interna.
- Estado físico al ingreso (pantalla rota, humedad, abierto por terceros…) y accesorios dejados.
- **Seña** al ingreso (típico cuando hay que encargar el repuesto), descontada del cobro final.
- **Presupuesto que el cliente aprueba o rechaza online** desde el link de seguimiento.
- Comprobante firmado con condiciones (backup, cuenta Google/FRP, humedad, garantía de 30 días, abandono a 60 días) y **etiqueta** para el equipo.
- Avisos por WhatsApp por estado y alertas de atrasos / equipos sin retirar.

### Qué se construyó
- `repair_order`: `device_brand`, `lock_type`, `lock_code`, `priority`, `deposit_amount`, `deposit_sale_id`, `approval_status`,
  `approval_decided_at` (migración `20261214000000_repair_shop_intake`, que además habilita `ANDROID` en el CHECK de rubro).
- `POST /apple/repairs/:id/deposit` (seña = venta propia), `POST /public/repairs/:token/approval` (aprobar/rechazar).
- Servicio técnico movido a `/dashboard/repairs` (Apple y Android); `/dashboard/apple/repairs/*` redirige.
- Catálogo de marcas/modelos Android en `src/lib/repairs.ts`; patrón dibujable en `src/components/repairs/pattern-lock.tsx`.
- Inicio del local Android: resumen del taller (`RepairsOverview`).

## Ingreso rápido (2026-12-15)
- Formulario de una pantalla: obligatorio solo cliente, equipo, falla y si enciende. El resto es opcional; la prueba de
  funciones, el IMEI y la garantía están en "Más datos". Lo que no se marca como probado se imprime como no probado.
- Al crear la orden se imprime sola una A4 con dos cortes: copia del cliente, copia del local y etiqueta.
  Las dos copias llevan la garantía (30 días por defecto) y la firma del cliente. Componentes en `src/components/repairs/repair-print.tsx`.
- **Link de seguimiento automático por WhatsApp** (`RepairNoticeService`): sale del número propio del local si lo conectó
  con sus credenciales, o del número de PAMPA. Queda como nota interna de la orden; si Meta no lo entrega, el webhook lo
  marca como fallido. Sin `REPAIR_TRACKING_TEMPLATE` está apagado y queda el botón "Mandar link por WhatsApp".

Plantilla a crear en Meta (categoría Utilidad, idioma `es_AR`, en la cuenta del número que envía), por ejemplo
`equipo_recibido`:

> Hola {{1}}! Recibimos tu {{2}} en {{3}}. Tu número de orden es {{4}}. Podés seguir el estado de la reparación acá: {{5}}
> Este es un aviso automático; por consultas comunicate con el local.

Una vez aprobada, y con medio de pago cargado en la cuenta de WhatsApp: `REPAIR_TRACKING_TEMPLATE=equipo_recibido` en Railway.

## Ingreso por voz (2026-12-17)
- Botón "Hablar" en el ingreso de equipo (`src/components/repairs/voice-intake.tsx`), visible con `ai.use`. Graba hasta 2 minutos.
- `POST /apple/repairs/voice-intake`: `gpt-transcribe` pasa el audio a texto y `gpt-5-mini` saca los campos
  (`AiGatewayService.extractRepairIntake`). Descuenta créditos de PAMPA IA de la empresa. No crea la orden ni guarda el audio.
- Solo completa lo que se dijo; un segundo audio agrega. La pantalla muestra qué falta y la persona confirma.
- Las opciones del prompt (`repair-intake-prompt.ts`) copian las de `src/lib/repairs.ts`: si cambian allá, cambiarlas acá.

## Próximos sprints
- Lista de precios de reparaciones por marca/modelo (presupuesto en un clic).
- Restock de repuestos y accesorios (mínimos, pedido a proveedor).
- Tienda online, plan canje y cotización del dólar para Android.
- Mezcla Apple + Android en un mismo local.
