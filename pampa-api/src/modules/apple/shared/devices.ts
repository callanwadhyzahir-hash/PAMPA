export const DEVICE_CONDITIONS = [
  'NEW_SEALED',
  'NEW_OPEN',
  'USED',
  'REFURBISHED',
] as const;
export type DeviceCondition = (typeof DEVICE_CONDITIONS)[number];

export const DEVICE_GRADES = ['A+', 'A', 'B', 'C'] as const;

export const DEVICE_STATUSES = [
  'IN_STOCK',
  'RESERVED',
  'SOLD',
  'IN_REPAIR',
  'RETURNED',
] as const;
export type DeviceStatus = (typeof DEVICE_STATUSES)[number];

/** Statuses in which the unit is physically in the shop. */
export const ON_HAND_STATUSES: DeviceStatus[] = [
  'IN_STOCK',
  'RESERVED',
  'IN_REPAIR',
];

/** Statuses from which the unit can be sold. */
export const SELLABLE_STATUSES: DeviceStatus[] = ['IN_STOCK', 'RESERVED'];

const CONDITION_LABELS: Record<string, string> = {
  NEW_SEALED: 'Nuevo sellado',
  NEW_OPEN: 'Nuevo abierto',
  USED: 'Usado',
  REFURBISHED: 'Reacondicionado',
};

export function deviceLabel(device: {
  model: string;
  capacity: string | null;
  color: string | null;
  condition: string;
  grade?: string | null;
}): string {
  const base = [device.model, device.capacity, device.color]
    .filter(Boolean)
    .join(' ');
  if (device.condition === 'NEW_SEALED') return base;
  const condition = CONDITION_LABELS[device.condition] ?? device.condition;
  return `${base} (${condition}${device.grade ? ` ${device.grade}` : ''})`;
}

export function deviceCode(device: {
  imei: string | null;
  serial_number: string | null;
}): string {
  return device.imei ?? device.serial_number ?? 'EQUIPO';
}
