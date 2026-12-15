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
}

/**
 * Label stuck on the back of the phone. 55 × 72 mm of content: with the cut
 * margin it ends up at about 65 × 82 mm, which fits the back of a regular
 * phone. Ordered by what a technician looks for first.
 */
export function RepairLabel({ order }: { order: RepairOrderDetail }) {
  const legacyCode = typeof order.intake_checklist?.codigo === 'string' ? order.intake_checklist.codigo : null;
  const isPattern = order.lock_type === 'PATTERN';
  const code = order.lock_type === 'NONE' ? legacyCode : order.lock_code;
  return (
    <div className="flex h-[72mm] w-[55mm] flex-col gap-[1.2mm] overflow-hidden text-[10pt] leading-tight text-black">
      <div className="flex shrink-0 items-start justify-between gap-[1mm]">
        <div className="min-w-0">
          <p className="whitespace-nowrap text-[14pt] font-extrabold leading-none">{orderNumber(order.order_number)}</p>
          {order.priority === 'URGENT' ? (
            <p className="mt-[1mm] inline-block border-2 border-black px-[1mm] text-[10pt] font-extrabold leading-tight">URGENTE</p>
          ) : null}
          <p className="mt-[1mm] text-[8pt]">Ingresó {formatDate(order.received_at)}</p>
          {order.promised_at ? <p className="text-[8.5pt] font-bold">Entrega {formatDate(order.promised_at)}</p> : null}
        </div>
        <QrImage value={benchUrl(order.id)} label="QR de la ficha técnica" className="size-[20mm] shrink-0 [&_svg]:size-full" />
      </div>
      <p className="line-clamp-2 shrink-0 text-[14pt] font-bold leading-[1.1]">
        {deviceLabel(order)}{order.device_color ? ` ${order.device_color}` : ''}
      </p>
      <div className="shrink-0 border-y border-black py-[0.8mm]">
        <p className="line-clamp-3 text-[12pt] font-medium leading-[1.15]">{order.reported_issue}</p>
      </div>
      <div className="flex min-h-0 flex-1 items-center gap-[2mm]">
        {isPattern ? (
          <>
            <span className="text-[9pt] font-bold">Patrón</span>
            <PatternView value={order.lock_code} className="size-auto h-full max-h-[27mm] min-h-0" />
          </>
        ) : code ? (
          <p className="min-w-0 break-all text-[9pt]">
            {LOCK_LABELS[order.lock_type === 'NONE' ? 'PIN' : order.lock_type]}: <span className="font-mono text-[18pt] font-bold">{code}</span>
          </p>
        ) : (
          <p className="font-bold">Sin bloqueo</p>
        )}
      </div>
      <p className="shrink-0 truncate text-[9pt]">{order.customer_name}</p>
    </div>
  );
}

const RESULT_MARK = { OK: '✔', FAIL: '✘', NA: '—' } as const;

/** One A4: receipt to sign plus the device label in the bottom-left corner. */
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
  const checklist = order.intake_checklist ?? {};
  // Whether it turns on has its own line above the functional test.
  const checks = orderChecks(vertical, checklist).filter((item) => item.key !== 'enciende');
  const tested = checks.some((item) => item.result === 'OK' || item.result === 'FAIL');
  const powersOn = readCheck(checklist.enciende);
  const physical = PHYSICAL_CONDITIONS.filter((item) => checklist[`fis_${item.key}`] === true).map((item) => item.label);
  const observations = typeof checklist.observaciones === 'string' ? checklist.observaciones : null;
  const amount = order.final_amount ?? order.estimate_amount;
  const depositCharged = order.deposit_sale && order.deposit_sale.status !== 'CANCELLED';
  const shopName = shop?.name ?? 'Servicio técnico';
  const rows: Array<[string, string]> = [
    ['Cliente', `${order.customer_name}${order.customer_phone ? ` · ${order.customer_phone}` : ''}`],
    ['Equipo', `${deviceLabel(order)}${order.device_color ? ` · ${order.device_color}` : ''}${order.imei ? ` · IMEI ${order.imei}` : ''}`],
    ['Falla reportada', order.reported_issue],
    ['Accesorios entregados', order.accessories ?? 'Ninguno'],
    ['Presupuesto', order.is_warranty ? 'Garantía (sin cargo)' : amount ? ars(amount) : 'A confirmar tras el diagnóstico'],
  ];
  if (depositCharged) rows.push(['Seña abonada', ars(order.deposit_amount)]);
  else if (agreedDeposit && agreedDeposit > 0) rows.push(['Seña acordada', ars(agreedDeposit)]);

  return (
    <div className="repair-sheet flex min-h-[279mm] flex-col text-[12px] leading-snug">
      <div className="flex items-start justify-between border-b border-gray-400 pb-3">
        <div>
          <p className="text-xl font-bold">{shopName}</p>
          <p className="text-gray-600">
            {[shop?.tax_id ? `CUIT ${shop.tax_id}` : null, shop?.phone, order.branch?.name].filter(Boolean).join(' · ')}
          </p>
        </div>
        <div className="text-right">
          <p className="text-base font-bold">Orden {orderNumber(order.order_number)}</p>
          <p className="text-gray-600">Ingreso: {formatDate(order.received_at, true)}</p>
          {order.promised_at ? <p className="text-gray-600">Fecha estimada: {formatDate(order.promised_at)}</p> : null}
        </div>
      </div>

      <table className="mt-3 w-full text-left">
        <tbody>
          {rows.map(([label, value]) => (
            <tr key={label} className="border-b border-gray-200 align-top">
              <th className="w-[42mm] py-1.5 font-medium text-gray-600">{label}</th>
              <td className="break-words py-1.5">{value}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <p className="mt-3 font-semibold">
        Estado al ingresar{powersOn ? `: ${powersOn === 'OK' ? 'enciende' : 'NO enciende'}` : ''}
        {checklist.cuentaVinculada === true ? ` · ${vertical === 'APPLE' ? 'iCloud activo' : 'cuenta Google activa'}` : ''}
      </p>
      {tested ? (
        <>
          <div className="mt-1 grid grid-cols-4 gap-x-2 gap-y-0.5 text-[11px]">
            {checks.map((item) => (
              <span key={item.key}>{item.result ? RESULT_MARK[item.result] : '☐'} {item.label}</span>
            ))}
          </div>
          <p className="mt-0.5 text-[10px] text-gray-500">✔ funciona · ✘ falla · — sin probar</p>
        </>
      ) : (
        <p className="text-[11px]">Las funciones del equipo no se probaron al recibirlo.</p>
      )}
      {physical.length || observations ? (
        <p className="mt-1 text-[11px]">
          <span className="font-semibold">Estado físico: </span>{[...physical, observations].filter(Boolean).join('. ')}
        </p>
      ) : null}

      <div className="mt-3 flex items-center gap-3 rounded border border-gray-400 p-2">
        <QrImage value={trackingUrl(order.tracking_token)} label="QR de seguimiento" className="size-[18mm] shrink-0 [&_svg]:size-full" />
        <div className="min-w-0 text-[11px]">
          <p className="font-semibold">Seguí tu reparación online</p>
          <p className="break-all font-mono text-[10px]">{trackingUrl(order.tracking_token)}</p>
        </div>
      </div>

      <div className="mt-auto flex break-inside-avoid items-stretch pt-5">
        <div className="relative shrink-0 border-r-2 border-t-2 border-dashed border-gray-500 pr-[2mm] pt-[2mm]">
          <span className="absolute -top-[2.2mm] left-[4mm] bg-white px-1 text-[13px] leading-none" aria-hidden>✂</span>
          <RepairLabel order={order} />
        </div>
        <div className="flex min-w-0 flex-1 flex-col pl-[5mm]">
          <div className="space-y-1 text-[9.5px] leading-[1.3] text-gray-700">
            <p>1. El presupuesto puede variar tras el diagnóstico; no se realizará ningún trabajo adicional sin tu aprobación. La seña no es reembolsable si el repuesto ya fue encargado.</p>
            <p>2. La reparación tiene {order.warranty_days} días de garantía sobre el trabajo y los repuestos colocados. No cubre golpes, humedad, pantallas rotas ni equipos abiertos por terceros.</p>
            <p>3. No nos responsabilizamos por la información almacenada: hacé una copia de seguridad. Si hay que restaurar el equipo, vas a necesitar la contraseña de tu cuenta {vertical === 'APPLE' ? 'de iCloud' : 'de Google'}.</p>
            <p>4. Equipos con humedad o que ingresan sin encender pueden presentar fallas no detectables al recibirlos.</p>
            <p>5. Solo se entregan accesorios declarados en esta orden. Los equipos no retirados dentro de los 90 días de avisado se considerarán abandonados conforme a la normativa vigente.</p>
          </div>
          <div className="mt-auto grid grid-cols-2 items-end gap-[6mm] text-center text-[11px]">
            <p className="pb-1 text-sm font-bold">{shopName}</p>
            <p className="border-t border-gray-500 pt-1 text-gray-600">Firma y aclaración del cliente</p>
          </div>
        </div>
      </div>
    </div>
  );
}
