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
        {/* The customer's name leads, inverted so it can be read from across the bench. */}
        <p className="line-clamp-2 shrink-0 break-words bg-black px-[1.5mm] py-[1mm] text-[17pt] font-extrabold uppercase leading-[1.05] text-white [-webkit-print-color-adjust:exact] [print-color-adjust:exact]">
          {order.customer_name}
        </p>
        <div className="flex shrink-0 items-center gap-[2mm]">
          <p className="whitespace-nowrap text-[13pt] font-extrabold leading-none">{orderNumber(order.order_number)}</p>
          {order.priority === 'URGENT' ? (
            <p className="border-2 border-black px-[1mm] text-[9pt] font-extrabold leading-tight">URGENTE</p>
          ) : null}
        </div>
        <p className="shrink-0 text-[8pt]">
          Ingresó {formatDate(order.received_at)}
          {order.promised_at ? <span className="font-bold"> · Entrega {formatDate(order.promised_at)}</span> : null}
        </p>
        <p className="line-clamp-2 shrink-0 text-[12pt] font-bold leading-[1.1]">
          {deviceLabel(order)}{order.device_color ? ` ${order.device_color}` : ''}
        </p>
        <div className="shrink-0 border-y border-black py-[0.8mm]">
          <p className="line-clamp-2 text-[10pt] font-medium leading-[1.15]">{order.reported_issue}</p>
        </div>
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
    <div className="relative flex h-[4mm] items-center" aria-hidden>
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
    <div className="text-[10px] leading-[1.2]">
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
    <div className="shrink-0 border-b border-gray-400 pb-[1mm] text-[10px] leading-tight text-gray-700">
      <div className="flex items-baseline justify-between gap-[4mm] text-gray-900">
        <p className="min-w-0 truncate text-[15px] font-bold leading-tight">{shop?.name ?? 'Servicio técnico'}</p>
        <p className="shrink-0 text-[10px] font-semibold uppercase">{copy}</p>
        <p className="shrink-0 text-[15px] font-bold leading-tight">Orden {orderNumber(order.order_number)}</p>
      </div>
      <div className="flex justify-between gap-[4mm]">
        <p className="min-w-0 truncate">
          {[shop?.tax_id ? `CUIT ${shop.tax_id}` : null, shop?.phone, order.branch?.name].filter(Boolean).join(' · ')}
        </p>
        <p className="shrink-0">
          Ingreso: {formatDate(order.received_at, true)}{order.promised_at ? ` · Fecha estimada: ${formatDate(order.promised_at)}` : ''}
        </p>
      </div>
    </div>
  );
}

function OrderRows({ rows }: { rows: Array<[string, string]> }) {
  return (
    <dl className="text-[10.5px] leading-[1.2]">
      {rows.map(([label, value]) => (
        <div key={label} className="flex gap-[2mm] py-[0.25mm]">
          <dt className="w-[19mm] shrink-0 text-gray-600">{label}</dt>
          <dd className={`min-w-0 break-words font-medium ${label === 'Falla' ? 'line-clamp-3' : label === 'Cliente' ? 'line-clamp-1' : 'line-clamp-2'}`}>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

const WARRANTY_EXCLUSIONS = [
  'Golpes, caídas, presión, o pantalla y tapa rotas o rayadas tras la entrega.',
  'Líquidos, humedad u óxido, aunque el equipo sea resistente al agua: al abrirlo puede perder esa resistencia.',
  'Equipo abierto o reparado por terceros, o sellos y etiquetas rotos o quitados.',
  'Cargadores, cables o accesorios no originales o en mal estado; picos de tensión.',
  'Otras fallas, software, actualizaciones, virus, cuentas iCloud/Google o datos.',
  'Desgaste normal de la batería: se garantiza que funcione, no cuánto dura.',
];

const WARRANTY_CLAIM_TERMS = [
  'Para usarla, traé el equipo y este comprobante (o el link de seguimiento). Si la falla está cubierta, se repara sin costo; si no, te presupuestamos antes.',
  'No se reintegra dinero, salvo que la reparación no pueda realizarse.',
];

const UNCLAIMED_DEVICE_TERMS = [
  'Te avisamos por WhatsApp o email cuando está listo. Tenés 30 días corridos para retirarlo; después se cobra el precio vigente de reparación y repuestos.',
  'A los 60 días del aviso, sin retiro ni contacto, se considera abandonado: el local puede darlo de baja, marcarlo como perdido o descartarlo, y no se puede reclamar el equipo, sus datos ni compensación.',
];

function TermsList({ title, items, ordered = false }: { title: string; items: string[]; ordered?: boolean }) {
  const List = ordered ? 'ol' : 'ul';
  return (
    <div className="mb-[0.8mm]">
      <p className="break-after-avoid font-bold">{title}</p>
      <List className={`pl-[3.5mm] ${ordered ? 'list-decimal' : 'list-disc'}`}>
        {items.map((item) => <li key={item} className="break-inside-avoid">{item}</li>)}
      </List>
    </div>
  );
}

/** Warranty and service terms, worded to fit twice on one A4: same text on both copies. */
function WarrantyTerms({ order, shop, vertical, compact = false }: {
  order: RepairOrderDetail;
  shop: RepairShop | null;
  vertical: BusinessVertical | undefined;
  /** Smaller type in three columns, for the customer's copy. */
  compact?: boolean;
}) {
  const days = order.warranty_days;
  const serviceTerms = [
    `No respondemos por los datos del equipo: hacé una copia de seguridad antes de dejarlo. Para restaurarlo vas a necesitar tu contraseña ${vertical === 'APPLE' ? 'de iCloud' : 'de Google'}.`,
    'Si ingresa golpeado, con humedad o sin encender, la reparación puede provocar otras fallas no cubiertas. Al aprobar el presupuesto aceptás ese riesgo.',
    'El presupuesto puede variar tras el diagnóstico; no hacemos nada adicional sin tu aprobación. La seña no se devuelve si el repuesto ya fue encargado.',
    'Solo se entregan los accesorios declarados en esta orden.',
  ];
  return (
    <div className={`${compact ? 'text-[8.5px] leading-[1.15]' : 'text-[9.5px] leading-[1.2]'} text-black`}>
      <p className="mb-[0.8mm]">
        <span className="text-[11px] font-bold uppercase">{days > 0 ? `Garantía: ${days} días. ` : 'Reparación sin garantía. '}</span>
        {days > 0
          ? `${shop?.name ?? 'El local'} garantiza esta reparación por ${days} días corridos desde la entrega del equipo. Cubre solo la falla reparada y los repuestos colocados: si vuelve la misma falla, o si el repuesto tiene defectos de fábrica o de colocación.`
          : null}
      </p>
      <div className={compact ? 'columns-3 gap-[4mm]' : 'columns-2 gap-[5mm]'}>
        {days > 0 ? <TermsList title="Qué no cubre (anula la garantía)" items={WARRANTY_EXCLUSIONS} ordered /> : null}
        <TermsList title="Condiciones" items={days > 0 ? [...WARRANTY_CLAIM_TERMS, ...serviceTerms] : serviceTerms} />
        <TermsList title="Equipos no retirados" items={UNCLAIMED_DEVICE_TERMS} />
      </div>
      <p className="font-semibold">
        No se limitan los derechos de la Ley 24.240 de Defensa del Consumidor.{' '}
        {compact ? 'El cliente aceptó estas condiciones al firmar la copia del local.' : 'Al firmar, el cliente acepta estas condiciones.'}
      </p>
    </div>
  );
}

/** Only the shop's copy is signed; the intake date is already printed in the header. */
function CustomerSignature() {
  return (
    <div className="flex min-w-0 flex-1 items-end gap-[4mm] text-[10px]">
      <p className="flex flex-1 items-end gap-[2mm] whitespace-nowrap">Firma del cliente: <span className="flex-1 border-b border-gray-700" /></p>
    </div>
  );
}

/** Order data, intake condition and terms, shared by both copies. */
function CopyBody({ order, shop, vertical, rows, compact = false }: {
  order: RepairOrderDetail;
  shop: RepairShop | null;
  vertical: BusinessVertical | undefined;
  rows: Array<[string, string]>;
  compact?: boolean;
}) {
  return (
    <>
      <div className="flex gap-[5mm]">
        <div className="min-w-0 flex-1"><OrderRows rows={rows} /></div>
        <div className="w-[92mm] shrink-0"><IntakeCondition order={order} vertical={vertical} /></div>
      </div>
      <WarrantyTerms order={order} shop={shop} vertical={vertical} compact={compact} />
    </>
  );
}

/**
 * One A4 cut straight across in three strips: a compact customer's copy, the
 * shop's copy and the device label. Both copies carry the warranty; only the
 * shop's copy is signed by the customer. The unlock code is only on the label.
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
  const deposit = depositCharged
    ? ` · Seña abonada: ${ars(order.deposit_amount)}`
    : agreedDeposit && agreedDeposit > 0 ? ` · Seña acordada: ${ars(agreedDeposit)}` : '';
  const rows: Array<[string, string]> = [
    ['Cliente', `${order.customer_name}${order.customer_phone ? ` · ${order.customer_phone}` : ''}`],
    ['Equipo', `${deviceLabel(order)}${order.device_color ? ` · ${order.device_color}` : ''}${order.imei ? ` · IMEI ${order.imei}` : ''}`],
    ['Falla', order.reported_issue],
    ['Accesorios', order.accessories ?? 'Ninguno'],
    ['Presupuesto', `${order.is_warranty ? 'Garantía (sin cargo)' : amount ? ars(amount) : 'A confirmar tras el diagnóstico'}${deposit}`],
  ];

  return (
    <div className="repair-sheet text-gray-900">
      <section className="flex break-inside-avoid flex-col gap-[1.5mm]">
        <CopyHeader order={order} shop={shop} copy="Copia para el cliente" />
        <CopyBody order={order} shop={shop} vertical={vertical} rows={rows} compact />
        <div className="mt-auto flex items-end gap-[5mm]">
          <div className="flex shrink-0 items-center gap-[1.5mm]">
            <QrImage value={trackingUrl(order.tracking_token)} label="QR de seguimiento" className="size-[13mm] shrink-0 [&_svg]:size-full" />
            <p className="w-[20mm] text-[9.5px] font-semibold leading-tight">Seguí tu reparación online</p>
          </div>
          <div className="flex-1" />
          <div className="w-[42mm] shrink-0 text-center">
            <div className="flex h-[10mm] items-end justify-center pb-[0.5mm]">
              {shop?.logo_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={shop.logo_url} alt={shop.name} className="max-h-full max-w-full object-contain" />
              ) : (
                <p className="line-clamp-2 text-[11px] font-bold leading-tight">{shop?.name}</p>
              )}
            </div>
            <p className="border-t border-gray-500 text-[9.5px] text-gray-600">Firma del servicio técnico</p>
          </div>
        </div>
      </section>

      <CutLine />

      <section className="flex min-h-[110mm] break-inside-avoid flex-col gap-[1.5mm]">
        <CopyHeader order={order} shop={shop} copy="Copia para el local" />
        <CopyBody order={order} shop={shop} vertical={vertical} rows={rows} />
        <div className="mt-auto flex pt-[10mm]"><CustomerSignature /></div>
      </section>

      <CutLine />

      <section className="flex break-inside-avoid">
        <div className="border-r-2 border-dashed border-gray-500">
          <RepairLabel order={order} />
        </div>
        <p className="self-center pl-[5mm] text-[10px] text-gray-500">← Etiqueta para pegar detrás del equipo</p>
      </section>
    </div>
  );
}
