import { QrImage } from '@/components/barcode/qr-image';
import { PatternView } from '@/components/repairs/pattern-lock';
import { ars, formatDate, orderNumber, trackingUrl } from '@/lib/apple';
import { LOCK_LABELS, PHYSICAL_CONDITIONS, benchUrl, deviceLabel, orderChecks, readCheck } from '@/lib/repairs';
import type { RepairOrderDetail } from '@/services/apple/apple.service';
import type { BusinessVertical } from '@/types/auth';

export interface RepairShop {
  name: string;
  phone: string | null;
  tax_id: string;
  logo_url: string | null;
}

/**
 * Label stuck on the back of the phone, sideways: 110 × 54 mm, a bit smaller
 * than a regular phone. Ordered by what a technician looks for first.
 */
export function RepairLabel({ order }: { order: RepairOrderDetail }) {
  const legacyCode = typeof order.intake_checklist?.codigo === 'string' ? order.intake_checklist.codigo : null;
  const isPattern = order.lock_type === 'PATTERN';
  const code = order.lock_type === 'NONE' ? legacyCode : order.lock_code;
  return (
    <div className="flex h-[54mm] w-[110mm] gap-[3mm] overflow-hidden p-[2mm] text-[10pt] leading-tight text-black">
      <div className="flex min-w-0 flex-1 flex-col gap-[1.2mm]">
        <div className="flex shrink-0 items-center gap-[2mm]">
          <p className="whitespace-nowrap text-[15pt] font-extrabold leading-none">{orderNumber(order.order_number)}</p>
          {order.priority === 'URGENT' ? (
            <p className="border-2 border-black px-[1mm] text-[9pt] font-extrabold leading-tight">URGENTE</p>
          ) : null}
        </div>
        <p className="shrink-0 text-[8pt]">
          Ingresó {formatDate(order.received_at)}
          {order.promised_at ? <span className="font-bold"> · Entrega {formatDate(order.promised_at)}</span> : null}
        </p>
        <p className="line-clamp-2 shrink-0 text-[14pt] font-bold leading-[1.1]">
          {deviceLabel(order)}{order.device_color ? ` ${order.device_color}` : ''}
        </p>
        <div className="shrink-0 border-y border-black py-[0.8mm]">
          <p className="line-clamp-3 text-[11pt] font-medium leading-[1.15]">{order.reported_issue}</p>
        </div>
        <p className="mt-auto shrink-0 truncate text-[9pt]">{order.customer_name}</p>
      </div>
      <div className="flex w-[28mm] shrink-0 flex-col items-center justify-between gap-[1mm] text-center">
        <QrImage value={benchUrl(order.id)} label="QR de la ficha técnica" className="size-[21mm] shrink-0 [&_svg]:size-full" />
        {isPattern ? (
          <div className="flex min-h-0 flex-1 flex-col items-center">
            <span className="text-[8pt] font-bold">Patrón</span>
            <PatternView value={order.lock_code} className="size-[23mm]" />
          </div>
        ) : code ? (
          <p className="my-auto w-full break-all text-[8pt]">
            {LOCK_LABELS[order.lock_type === 'NONE' ? 'PIN' : order.lock_type]}
            <span className={`block font-mono font-bold leading-tight ${code.length > 6 ? 'text-[10pt]' : 'text-[18pt]'}`}>{code}</span>
          </p>
        ) : (
          <p className="my-auto font-bold">Sin bloqueo</p>
        )}
      </div>
    </div>
  );
}

function CutLine() {
  return (
    <div className="relative flex h-[5mm] items-center" aria-hidden>
      <div className="w-full border-t-2 border-dashed border-gray-500" />
      <span className="absolute left-[4mm] bg-white px-1 text-[13px] leading-none">✂</span>
    </div>
  );
}

type CheckItem = ReturnType<typeof orderChecks>[number];

/** Condition at intake in a few lines: the same text goes on both copies. */
function IntakeCondition({ order, vertical }: { order: RepairOrderDetail; vertical: BusinessVertical | undefined }) {
  const checklist = order.intake_checklist ?? {};
  // Whether it turns on is said first, apart from the functional test.
  const checks = orderChecks(vertical, checklist).filter((item) => item.key !== 'enciende');
  const powersOn = readCheck(checklist.enciende);
  const labels = (result: CheckItem['result']) => checks.filter((item) => item.result === result).map((item) => item.label).join(', ');
  const failing = labels('FAIL');
  const working = labels('OK');
  const untested = labels('NA');
  const physical = PHYSICAL_CONDITIONS.filter((item) => checklist[`fis_${item.key}`] === true).map((item) => item.label);
  const observations = typeof checklist.observaciones === 'string' ? checklist.observaciones : null;
  return (
    <div className="text-[10px] leading-[1.3]">
      <p className="font-semibold">
        Estado al ingresar{powersOn ? `: ${powersOn === 'OK' ? 'enciende' : 'NO enciende'}` : ''}
        {checklist.cuentaVinculada === true ? ` · ${vertical === 'APPLE' ? 'iCloud activo' : 'cuenta Google activa'}` : ''}
      </p>
      {failing || working ? (
        <p className="line-clamp-5">
          {[failing && `No funciona: ${failing}`, working && `Funciona: ${working}`, untested && `Sin probar: ${untested}`].filter(Boolean).join(' · ')}
        </p>
      ) : (
        <p>Las funciones del equipo no se probaron al recibirlo.</p>
      )}
      {physical.length || observations ? (
        <p className="line-clamp-5">
          <span className="font-semibold">Estado físico: </span>{[...physical, observations].filter(Boolean).join('. ')}
        </p>
      ) : null}
    </div>
  );
}

function CopyHeader({ order, shop, copy }: { order: RepairOrderDetail; shop: RepairShop | null; copy: string }) {
  return (
    <div className="flex shrink-0 items-start justify-between gap-[4mm] border-b border-gray-400 pb-[1.5mm]">
      <div className="min-w-0">
        <p className="truncate text-[17px] font-bold leading-tight">{shop?.name ?? 'Servicio técnico'}</p>
        <p className="truncate text-[10px] text-gray-600">
          {[shop?.tax_id ? `CUIT ${shop.tax_id}` : null, shop?.phone, order.branch?.name].filter(Boolean).join(' · ')}
        </p>
        <p className="text-[10px] font-semibold uppercase">{copy}</p>
      </div>
      <div className="shrink-0 text-right text-[10px] text-gray-600">
        <p className="text-[15px] font-bold leading-tight text-gray-900">Orden {orderNumber(order.order_number)}</p>
        <p>Ingreso: {formatDate(order.received_at, true)}</p>
        {order.promised_at ? <p>Fecha estimada: {formatDate(order.promised_at)}</p> : null}
      </div>
    </div>
  );
}

function OrderRows({ rows }: { rows: Array<[string, string]> }) {
  return (
    <dl className="text-[11px] leading-[1.25]">
      {rows.map(([label, value]) => (
        <div key={label} className="flex gap-[2mm] border-b border-gray-200 py-[0.8mm]">
          <dt className="w-[24mm] shrink-0 text-gray-600">{label}</dt>
          <dd className="line-clamp-2 min-w-0 break-words">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * One sheet cut straight across in three strips: the customer's copy, the
 * shop's copy (signed by the customer) and the device label. The heights are
 * fixed and stay under 250 mm, so it fits A4 and Letter whatever margins the
 * printer uses. The unlock code is only on the label.
 */
export function RepairIntakeSheet({
  order,
  shop,
  vertical,
  agreedDeposit,
}: {
  order: RepairOrderDetail;
  shop: RepairShop | null;
  vertical: BusinessVertical | undefined;
  /** Deposit agreed at intake and not charged yet. */
  agreedDeposit?: number;
}) {
  const amount = order.final_amount ?? order.estimate_amount;
  const depositCharged = order.deposit_sale && order.deposit_sale.status !== 'CANCELLED';
  const rows: Array<[string, string]> = [
    ['Cliente', `${order.customer_name}${order.customer_phone ? ` · ${order.customer_phone}` : ''}`],
    ['Equipo', `${deviceLabel(order)}${order.device_color ? ` · ${order.device_color}` : ''}${order.imei ? ` · IMEI ${order.imei}` : ''}`],
    ['Falla reportada', order.reported_issue],
    ['Accesorios', order.accessories ?? 'Ninguno'],
    ['Presupuesto', order.is_warranty ? 'Garantía (sin cargo)' : amount ? ars(amount) : 'A confirmar tras el diagnóstico'],
  ];
  if (depositCharged) rows.push(['Seña abonada', ars(order.deposit_amount)]);
  else if (agreedDeposit && agreedDeposit > 0) rows.push(['Seña acordada', ars(agreedDeposit)]);

  return (
    <div className="repair-sheet text-gray-900">
      <section className="flex h-[114mm] break-inside-avoid flex-col gap-[2mm] overflow-hidden">
        <CopyHeader order={order} shop={shop} copy="Copia para el cliente" />
        <OrderRows rows={rows} />
        <IntakeCondition order={order} vertical={vertical} />
        <div className="mt-auto flex items-stretch gap-[5mm]">
          <div className="min-w-0 flex-1 space-y-[0.6mm] text-[8.5px] leading-[1.25] text-gray-700">
            <p>1. El presupuesto puede variar tras el diagnóstico; no se realizará ningún trabajo adicional sin tu aprobación. La seña no es reembolsable si el repuesto ya fue encargado.</p>
            <p>2. La reparación tiene {order.warranty_days} días de garantía sobre el trabajo y los repuestos colocados. No cubre golpes, humedad, pantallas rotas ni equipos abiertos por terceros.</p>
            <p>3. No nos responsabilizamos por la información almacenada: hacé una copia de seguridad. Si hay que restaurar el equipo, vas a necesitar la contraseña de tu cuenta {vertical === 'APPLE' ? 'de iCloud' : 'de Google'}.</p>
            <p>4. Equipos con humedad o que ingresan sin encender pueden presentar fallas no detectables al recibirlos.</p>
            <p>5. Solo se entregan accesorios declarados en esta orden. Los equipos no retirados dentro de los 90 días de avisado se considerarán abandonados conforme a la normativa vigente.</p>
          </div>
          <div className="flex w-[60mm] shrink-0 flex-col justify-between gap-[2mm]">
            <div className="flex items-center gap-[2mm]">
              <QrImage value={trackingUrl(order.tracking_token)} label="QR de seguimiento" className="size-[16mm] shrink-0 [&_svg]:size-full" />
              <p className="text-[10px] font-semibold leading-tight">Escaneá y seguí tu reparación online</p>
            </div>
            <div className="text-center">
              <div className="flex h-[14mm] items-end justify-center pb-[1mm]">
                {shop?.logo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={shop.logo_url} alt={shop.name} className="max-h-full max-w-full object-contain" />
                ) : (
                  <p className="text-sm font-bold">{shop?.name}</p>
                )}
              </div>
              <p className="border-t border-gray-500 pt-[0.5mm] text-[10px] text-gray-600">Firma del servicio técnico</p>
            </div>
          </div>
        </div>
      </section>

      <CutLine />

      <section className="flex h-[70mm] break-inside-avoid flex-col gap-[2mm] overflow-hidden">
        <CopyHeader order={order} shop={shop} copy="Copia para el local" />
        <div className="flex min-h-0 flex-1 gap-[5mm]">
          <div className="min-w-0 flex-1">
            <OrderRows rows={rows} />
          </div>
          <div className="flex w-[84mm] shrink-0 flex-col justify-between">
            <IntakeCondition order={order} vertical={vertical} />
            <div className="text-center text-[10px] text-gray-600">
              <p className="border-t border-gray-500 pt-[0.5mm]">Firma y aclaración del cliente</p>
              <p className="text-[8.5px]">Acepto las condiciones detalladas en la copia del cliente.</p>
            </div>
          </div>
        </div>
      </section>

      <CutLine />

      <section className="flex break-inside-avoid border-b-2 border-dashed border-gray-500">
        <div className="border-r-2 border-dashed border-gray-500">
          <RepairLabel order={order} />
        </div>
        <p className="self-center pl-[5mm] text-[10px] text-gray-500">← Etiqueta para pegar detrás del equipo</p>
      </section>
    </div>
  );
}
