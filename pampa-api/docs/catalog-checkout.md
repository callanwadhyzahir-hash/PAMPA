# Catálogo público — checkout, cobros y envíos

## Qué incluye
- **Cobros**: Mercado Pago Checkout Pro con la cuenta *del vendedor* (tarjetas,
  cuotas, débito, dinero en cuenta, Rapipago/Pago Fácil), transferencia
  (alias/CBU con descuento opcional), efectivo (descuento opcional) y "a coordinar".
- **Envíos**: retiro en local, reparto propio (tarifa fija + CPs), envío nacional
  con tarifa propia por provincia, envío gratis desde un monto y cotización en vivo
  Andreani / OCA / Correo Argentino vía Envia.com (cuenta del vendedor) con
  generación de etiquetas. Si Envia falla, se usa la tarifa propia.
- **Seguridad**: precios, envío y descuentos se recalculan siempre en el servidor;
  credenciales cifradas AES-256-GCM (`PAYMENTS_ENCRYPTION_KEY`); el webhook de MP
  nunca confía en el payload (relee el pago con el token del vendedor y valida
  monto/moneda/external_reference); transición de pago optimista (sin dobles).

## Puesta en producción
1. Aplicar la migración `20261202000000_add_catalog_checkout` (`prisma migrate deploy`).
2. Variables en Railway: `PAYMENTS_ENCRYPTION_KEY` (≥32 chars, `openssl rand -hex 32`),
   `API_PUBLIC_URL` (https del API, para el webhook) y opcional `ORDERS_EMAIL_FROM`.
3. Vendedor: Dashboard → Catálogo público → **Cobros y envíos**.

## Endpoints
Públicos (`/storefront/:slug`): `POST shipping/quote`, `POST orders` (con `delivery`,
`paymentMethod`), `GET orders/:token`, `POST orders/:token/pay`,
`POST webhooks/mercadopago`.
Vendedor: `GET|PUT /catalog/checkout`, `PUT|DELETE /catalog/checkout/mercadopago`,
`PUT|DELETE /catalog/checkout/envia`, `POST /catalog-orders/:id/payment`,
`POST /catalog-orders/:id/payment/sync`, `POST /catalog-orders/:id/fulfillment`,
`POST /catalog-orders/:id/shipping-label`.

## Pendiente / a validar
- Envia.com: el formato de `/ship/rate` y `/ship/generate` está implementado según su
  API pública pero no se probó con una cuenta real (probar primero en sandbox).
- La venta que se genera al aceptar el pedido no incluye envío ni descuento como
  líneas (quedan en las notas de la venta).

## Equipos con IMEI en la tienda (vertical iPhone)
- Interruptor `catalog.show_devices` (Catálogo público → "Mostrar equipos en la tienda").
  Publica los equipos `IN_STOCK` sin `hidden_from_store`; sin cotización USD cargada no se muestran.
- Publicaciones calculadas al vuelo (`StorefrontDevicesService`): nuevos agrupados por
  modelo + capacidad + color + condición + precio (id `n.<base64url>`); usados y
  reacondicionados uno por equipo (id `u.<deviceId>`). Nunca se expone el IMEI.
- Precio: USD × última cotización, en pesos (lo que cobra Mercado Pago), con referencia USD.
- `POST orders` acepta `devices: [{ listingId, quantity }]`: los IMEI pasan a `RESERVED`
  dentro de la transacción del pedido (una línea por unidad, `catalog_order_item.device_id`).
  Rechazar el pedido los devuelve a `IN_STOCK`; aceptarlo genera la venta con esos IMEI al
  precio en pesos del pedido (garantía automática al confirmar la venta, como en el POS).
