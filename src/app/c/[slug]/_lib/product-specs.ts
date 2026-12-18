export interface ProductSpec {
  value: string;
  label: string;
}

/** Headline figures read from the product's own name and description — never invented. */
export function productSpecs(name: string, description: string | null | undefined): ProductSpec[] {
  const text = `${name} ${description ?? ''}`;
  const specs: ProductSpec[] = [];
  const size = /(\d+(?:[.,]\d+)?)\s*(?:"|''|”)\s*(?:x\s*(\d))?/i.exec(text);
  if (size) specs.push({ value: `${size[1]}″${size[2] ? ` ×${size[2]}` : ''}`, label: size[2] ? 'Parlantes' : 'Tamaño' });
  const watts = /(\d+(?:[.,]\d+)?)\s*W\b/.exec(text);
  if (watts) specs.push({ value: `${watts[1]} W`, label: 'Potencia' });
  const battery = /(\d[\d.]*)\s*mAh\b/i.exec(text);
  if (battery) specs.push({ value: `${battery[1]} mAh`, label: 'Batería' });
  const bluetooth = /bluetooth\s*(\d(?:\.\d)?)/i.exec(text);
  if (bluetooth) specs.push({ value: bluetooth[1], label: 'Bluetooth' });
  const connector = /\b(USB-C|Lightning|Micro ?USB)\b(?!.*\b(?:USB-C|Lightning|Micro ?USB)\b)/i.exec(name);
  if (connector) specs.push({ value: connector[1], label: 'Conector' });
  return specs.slice(0, 4);
}
