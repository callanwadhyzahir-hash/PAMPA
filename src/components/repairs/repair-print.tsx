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
          <dd className="line-clamp-4 min-w-0 break-words">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

const WARRANTY_COVERED = [
  'Que vuelva a aparecer la misma falla que se reparó.',
  'Defectos de fábrica o de colocación del repuesto que instalamos.',
];

const WARRANTY_EXCLUSIONS = [
  'Golpes, caídas, presión, pantallas o tapas rotas o rayadas después de la entrega.',
  'Contacto con líquidos, humedad u oxidación, aunque el equipo diga que es resistente al agua. Después de abrir un equipo no podemos garantizar que siga siendo resistente al agua.',
  'Que el equipo haya sido abierto, reparado o manipulado por otra persona o local.',
  'Que se hayan roto o quitado las etiquetas o los sellos de garantía.',
  'Daños causados por cargadores, cables o accesorios no originales o en mal estado, o por picos de tensión.',
  'Fallas distintas de la reparada, aunque aparezcan en el mismo período.',
  'Problemas de software, actualizaciones, virus, cuentas iCloud/Google o pérdida de datos.',
  'Desgaste normal de baterías por uso (la batería tiene garantía de funcionamiento, no de duración).',
];

const WARRANTY_CONDITIONS = [
  'Para hacer uso de la garantía hay que presentar este comprobante (o el link de seguimiento) y el equipo.',
  'El equipo se revisa en el local. Si la falla está cubierta, se repara sin costo. Si no está cubierta, se informa el presupuesto antes de hacer cualquier trabajo.',
  'La garantía no incluye reintegro de dinero, salvo que la reparación no pueda realizarse.',
  'No nos hacemos responsables por la información guardada en el equipo. Recomendamos hacer una copia de seguridad antes de dejarlo.',
  'En equipos que ingresan con daños previos (por ejemplo, golpes o humedad), la reparación puede causar fallas en otras partes que no están cubiertas por esta garantía. El cliente acepta este riesgo al aprobar el presupuesto.',
];

const UNCLAIMED_DEVICE_TERMS = [
  'Avisamos al cliente cuando el equipo está listo, por WhatsApp o por email. Desde ese aviso tiene 30 días corridos para retirarlo.',
  'Pasados los 30 días, el presupuesto deja de estar congelado. Al retirar el equipo se cobra al precio vigente de la reparación y los repuestos.',
  'Pasados los 60 días desde el aviso sin que el cliente retire el equipo ni se comunique, se lo considera abandonado. El local puede darlo de baja, marcarlo como perdido o descartarlo, y el cliente no puede reclamar el equipo, sus datos ni ninguna compensación.',
];

function TermsList({ title, items, ordered = false }: { title: string; items: string[]; ordered?: boolean }) {
  const List = ordered ? 'ol' : 'ul';
  return (
    <div className="mb-[1.5mm]">
      <p className="break-after-avoid font-bold uppercase">{title}</p>
      <List className={`pl-[4mm] ${ordered ? 'list-decimal' : 'list-disc'}`}>
        {items.map((item) => <li key={item} className="break-inside-avoid">{item}</li>)}
      </List>
    </div>
  );
}

/** Full warranty and service terms: the same text goes on both copies. */
function WarrantyTerms({ order, shop, vertical, className }: {
  order: RepairOrderDetail;
  shop: RepairShop | null;
  vertical: BusinessVertical | undefined;
  className: string;
}) {
  const days = order.warranty_days;
  const intakeTerms = [
    'El presupuesto puede variar tras el diagnóstico; no se realiza ningún trabajo adicional sin aprobación del cliente. La seña no es reembolsable si el repuesto ya fue encargado.',
    `Si hay que restaurar el equipo, el cliente va a necesitar la contraseña de su cuenta ${vertical === 'APPLE' ? 'de iCloud' : 'de Google'}.`,
    'Los equipos con humedad o que ingresan sin encender pueden presentar fallas no detectables al recibirlos.',
    'Solo se entregan los accesorios declarados en esta orden.',
  ];
  return (
    <div className={className}>
      <p className="text-[1.2em] font-bold uppercase">
        {days > 0 ? `Garantía de servicio técnico – ${days} días` : 'Condiciones del servicio técnico – sin garantía'}
      </p>
      {days > 0 ? (
        <p className="mb-[1.5mm]">
          {shop?.name ?? 'El local'} garantiza la reparación detallada en este comprobante por {days} días corridos desde la entrega del equipo al cliente. La garantía cubre solamente la falla reparada y los repuestos colocados.
        </p>
      ) : null}
      <div className="columns-2 gap-[6mm]">
        {days > 0 ? (
          <>
            <TermsList title="Qué cubre" items={WARRANTY_COVERED} />
            <TermsList title="Qué no cubre (la garantía se anula si pasa alguna de estas cosas)" items={WARRANTY_EXCLUSIONS} ordered />
            <TermsList title="Condiciones" items={WARRANTY_CONDITIONS} />
          </>
        ) : null}
        <TermsList title="Equipos no retirados" items={UNCLAIMED_DEVICE_TERMS} />
        <TermsList title="Al ingresar el equipo" items={intakeTerms} />
      </div>
      <p className="font-semibold">
        {days > 0 ? 'Esta garantía no limita' : 'Estas condiciones no limitan'} los derechos del consumidor previstos en la Ley 24.240 de Defensa del Consumidor. Al firmar este comprobante, el cliente acepta estas condiciones.
      </p>
    </div>
  );
}

function CustomerSignature() {
  return (
    <div className="flex items-end gap-[6mm] text-[11px]">
      <p className="flex flex-1 items-end gap-[2mm] whitespace-nowrap">Firma del cliente: <span className="flex-1 border-b border-gray-700" /></p>
      <p className="whitespace-nowrap">Fecha: ____/____/______</p>
    </div>
  );
}

/**
 * Two sheets. First, the customer's copy; second, the shop's copy with the
 * device label to cut out at the bottom. Both copies carry the full warranty
 * and the customer's signature. Each sheet stays under 250 mm, so it fits A4
 * and Letter whatever margins the printer uses. The unlock code is only on the
 * label.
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
      <section className="flex min-h-[245mm] break-after-page flex-col gap-[3mm]">
        <CopyHeader order={order} shop={shop} copy="Copia para el cliente" />
        <OrderRows rows={rows} />
        <IntakeCondition order={order} vertical={vertical} />
        <WarrantyTerms order={order} shop={shop} vertical={vertical} className="text-[11px] leading-[1.35]" />
        <div className="mt-auto flex items-end justify-between gap-[5mm]">
          <div className="flex items-center gap-[2mm]">
            <QrImage value={trackingUrl(order.tracking_token)} label="QR de seguimiento" className="size-[20mm] shrink-0 [&_svg]:size-full" />
            <p className="w-[40mm] text-[11px] font-semibold leading-tight">Escaneá y seguí tu reparación online</p>
          </div>
          <div className="w-[70mm] text-center">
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
        <div className="pt-[6mm]"><CustomerSignature /></div>
      </section>

      <section className="flex min-h-[186mm] break-inside-avoid flex-col gap-[2mm]">
        <CopyHeader order={order} shop={shop} copy="Copia para el local" />
        <div className="flex gap-[5mm]">
          <div className="min-w-0 flex-1">
            <OrderRows rows={rows} />
          </div>
          <div className="w-[84mm] shrink-0">
            <IntakeCondition order={order} vertical={vertical} />
          </div>
        </div>
        <WarrantyTerms order={order} shop={shop} vertical={vertical} className="text-[9.5px] leading-[1.25]" />
        <div className="mt-auto pt-[8mm]"><CustomerSignature /></div>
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
