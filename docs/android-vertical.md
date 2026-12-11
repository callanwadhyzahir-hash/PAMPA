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
- Comprobante firmado con condiciones (backup, cuenta Google/FRP, humedad, abandono a 90 días) y **etiqueta** para el equipo.
- Avisos por WhatsApp por estado y alertas de atrasos / equipos sin retirar.

### Qué se construyó
- `repair_order`: `device_brand`, `lock_type`, `lock_code`, `priority`, `deposit_amount`, `deposit_sale_id`, `approval_status`,
  `approval_decided_at` (migración `20261214000000_repair_shop_intake`, que además habilita `ANDROID` en el CHECK de rubro).
- `POST /apple/repairs/:id/deposit` (seña = venta propia), `POST /public/repairs/:token/approval` (aprobar/rechazar).
- Servicio técnico movido a `/dashboard/repairs` (Apple y Android); `/dashboard/apple/repairs/*` redirige.
- Catálogo de marcas/modelos Android en `src/lib/repairs.ts`; patrón dibujable en `src/components/repairs/pattern-lock.tsx`.
- Inicio del local Android: resumen del taller (`RepairsOverview`).

## Próximos sprints
- Lista de precios de reparaciones por marca/modelo (presupuesto en un clic).
- Restock de repuestos y accesorios (mínimos, pedido a proveedor).
- Tienda online, plan canje y cotización del dólar para Android.
- Mezcla Apple + Android en un mismo local.
