# Vertical iPhone / Apple — investigación y alcance del próximo sprint

Fecha: 2026-12-06. Fuente principal: sitio público de CocosCRM (cocoscrm.com, páginas de inicio,
`/precios/` y `/sistema-para-tienda-de-iphone/`). Lo de abajo es un resumen propio, no una copia.

## Qué ya captura PAMPA en el registro

`company.business_vertical` (`GENERAL` | `APPLE`) y `company.business_profile` (JSON), expuestos en
`/auth/me` → `user.company.businessVertical / businessProfile`, y en el detalle de empresa de `/admin`.

| Campo             | Valores                                         | Para qué lo vamos a usar                         |
| ----------------- | ----------------------------------------------- | ------------------------------------------------ |
| `activity`        | `SALES`, `SALES_AND_REPAIR`                     | Activar el módulo de servicio técnico            |
| `salesChannel`    | `RETAIL`, `RETAIL_AND_WHOLESALE`, `WHOLESALE`   | Listas de precio mayorista / revendedor          |
| `acceptsTradeIns` | `true` / `false`                                | Plan canje como medio de pago                    |
| `priceCurrency`   | `ARS`, `USD`, `BOTH`                            | Precios/costos en USD y cotización al cobrar     |

## Qué ofrece la competencia (CocosCRM)

- **Stock por IMEI/serie**: cada equipo con IMEI, costo USD, precio, % batería, condición
  (nuevo / usado / reacondicionado, con grado), proveedor, depósito e historial. Carga con lector o Excel.
  En su plan más caro autocompleta modelo/capacidad/color desde el IMEI.
- **Plan canje**: el usado entra como medio de pago en la misma venta y queda en stock con IMEI,
  batería y costo; si hace falta, pasa a servicio técnico.
- **Dólares**: costo y precio en USD, conversión con cotización elegida al cobrar, cajas en ARS/USD/USDT,
  cobro mixto.
- **Garantías**: hoja de garantía imprimible; cambios y notas de crédito por garantía.
- **Servicio técnico**: órdenes de reparación con estados, repuestos usados, técnicos propios y
  externos, ganancia por reparación, link de seguimiento por WhatsApp, reparaciones "del gremio"
  con cuenta corriente aparte, turnos.
- **Mayorista**: catálogo mayorista/revendedor con lista de precios propia (plan alto).
- **Verificador de equipos** antes de comprar usados (lista negra, iCloud, operador) — plan alto.
- Factura electrónica ARCA en todos los planes.
- **Lo que NO tienen** (según su propio sitio): tienda online con carrito y pago, bot de WhatsApp.
  → Ventaja de PAMPA: tienda online con Mercado Pago + envíos ya en producción.
- Precios publicados: USD 25 / 89 / 249 por mes (Básico / Negocio / Empresa); prueba gratis 7 días.
- Su onboarding arranca en un cuestionario (`/questionnaire`), no pudimos leer sus preguntas
  porque se renderiza con JavaScript.

## Propuesta para el próximo sprint (personalización APPLE)

1. **Producto "equipo serializado"**: IMEI/serie único por unidad, modelo, capacidad, color,
   condición + grado, % batería, costo en USD. Venta por escaneo de IMEI.
2. **Precios en USD** con cotización del día configurable y cobro en ARS/USD/mixto
   (si `priceCurrency` ≠ `ARS`).
3. **Plan canje** como medio de pago que da de alta el usado en stock (si `acceptsTradeIns`).
4. **Servicio técnico** (si `activity = SALES_AND_REPAIR`): órdenes de reparación, estados,
   repuestos, técnico asignado, link de seguimiento para el cliente (reusar el patrón de seguimiento
   de pedidos del catálogo).
5. **Lista de precios mayorista** y precio por revendedor (si `salesChannel` incluye mayorista).
6. **Garantía**: plazo por equipo y comprobante de garantía imprimible.
7. **Panel personalizado**: menú, textos del dashboard y PAMPA IA con vocabulario del rubro
   (IMEI, batería, canje, reparaciones) según `businessVertical`.
