import { ANDROID_MODEL_IMAGES } from '@/lib/android-model-images';
import { catalogImageFor, normalizeName } from '@/lib/apple-catalog';

const ANDROID_INDEX = new Map<string, string>();
for (const [key, file] of Object.entries(ANDROID_MODEL_IMAGES)) {
  const [brand, model] = key.split('|');
  const path = `/android-models/${file}`;
  ANDROID_INDEX.set(normalizeName(`${brand}${model}`), path);
  // "Motorola Moto G54" and "Moto G54" both find the picture.
  if (!ANDROID_INDEX.has(normalizeName(model))) ANDROID_INDEX.set(normalizeName(model), path);
}

/**
 * Picture of a device (back and front) so technicians recognise it at a
 * glance. Null when no picture is known for that model.
 */
export function deviceImageFor(
  brand: string | null | undefined,
  model: string | null | undefined,
  color?: string | null,
): string | null {
  if (!model) return null;
  const apple = catalogImageFor(model, color) ?? (brand ? catalogImageFor(`${brand} ${model}`, color) : null);
  if (apple) return apple;
  const key = normalizeName(model);
  const brandKey = normalizeName(brand ?? '');
  return (
    ANDROID_INDEX.get(brandKey && !key.startsWith(brandKey) ? `${brandKey}${key}` : key) ??
    ANDROID_INDEX.get(key) ??
    null
  );
}
