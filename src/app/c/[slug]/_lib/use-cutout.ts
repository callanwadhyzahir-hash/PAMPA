'use client';

import { useEffect, useState } from 'react';

const MAX_SIDE = 900;

/**
 * Removes a plain white backdrop so a regular product photo can stand on a
 * dark scene. Works from the edges inwards, so white details inside the
 * product stay. Soft shadows become translucent black.
 *
 * Returns null when the photo has no white backdrop or the product itself is
 * mostly white, so the caller can show the photo on a light panel instead.
 */
function cutOut(image: HTMLImageElement): string | null {
  const scale = Math.min(1, MAX_SIDE / Math.max(image.naturalWidth, image.naturalHeight));
  const width = Math.round(image.naturalWidth * scale);
  const height = Math.round(image.naturalHeight * scale);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(image, 0, 0, width, height);
  const frame = context.getImageData(0, 0, width, height);
  const { data } = frame;

  // Already transparent: ready to use.
  if (data[3] < 10 && data[(width - 1) * 4 + 3] < 10) return canvas.toDataURL('image/png');

  const isBackdrop = (index: number) => {
    const r = data[index * 4];
    const g = data[index * 4 + 1];
    const b = data[index * 4 + 2];
    const low = Math.min(r, g, b);
    return low > 120 && Math.max(r, g, b) - low < 18;
  };

  const seen = new Uint8Array(width * height);
  const stack: number[] = [];
  let edge = 0;
  let whiteEdge = 0;
  const visitEdge = (index: number) => {
    edge += 1;
    if (Math.min(data[index * 4], data[index * 4 + 1], data[index * 4 + 2]) > 225) whiteEdge += 1;
    if (!seen[index] && isBackdrop(index)) {
      seen[index] = 1;
      stack.push(index);
    }
  };
  for (let x = 0; x < width; x += 1) {
    visitEdge(x);
    visitEdge((height - 1) * width + x);
  }
  for (let y = 0; y < height; y += 1) {
    visitEdge(y * width);
    visitEdge(y * width + width - 1);
  }
  if (whiteEdge / edge < 0.9) return null;

  while (stack.length > 0) {
    const index = stack.pop()!;
    const x = index % width;
    const neighbours = [
      x > 0 ? index - 1 : -1,
      x < width - 1 ? index + 1 : -1,
      index - width,
      index + width,
    ];
    for (const next of neighbours) {
      if (next < 0 || next >= seen.length || seen[next] || !isBackdrop(next)) continue;
      seen[next] = 1;
      stack.push(next);
    }
  }

  let kept = 0;
  let light = 0;
  let top = height;
  let bottom = 0;
  let left = width;
  let right = 0;
  for (let index = 0; index < seen.length; index += 1) {
    const at = index * 4;
    if (seen[index]) {
      const low = Math.min(data[at], data[at + 1], data[at + 2]);
      data[at] = 0;
      data[at + 1] = 0;
      data[at + 2] = 0;
      data[at + 3] = low > 244 ? 0 : 255 - low;
      continue;
    }
    kept += 1;
    if (Math.min(data[at], data[at + 1], data[at + 2]) > 170) light += 1;
    const x = index % width;
    const y = (index - x) / width;
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
    left = Math.min(left, x);
    right = Math.max(right, x);
  }
  if (kept < seen.length * 0.03 || light / kept > 0.45) return null;

  context.putImageData(frame, 0, 0);
  const trimmed = document.createElement('canvas');
  trimmed.width = right - left + 1;
  trimmed.height = bottom - top + 1;
  trimmed.getContext('2d')?.drawImage(canvas, -left, -top);
  return trimmed.toDataURL('image/png');
}

type Cutout = { src: string; status: 'ready' | 'unavailable'; url: string | null };

export function useCutout(src: string | null) {
  const [result, setResult] = useState<Cutout | null>(null);

  useEffect(() => {
    if (!src) return;
    let active = true;
    const image = new window.Image();
    image.onload = () => {
      let url: string | null = null;
      try {
        url = cutOut(image);
      } catch {
        // Canvas not readable: the caller falls back to the plain photo.
      }
      if (active) setResult({ src, status: url ? 'ready' : 'unavailable', url });
    };
    image.onerror = () => {
      if (active) setResult({ src, status: 'unavailable', url: null });
    };
    // Through Next's optimizer, so the pixels are same-origin and readable.
    image.src = `/_next/image?url=${encodeURIComponent(src)}&w=1080&q=75`;
    return () => {
      active = false;
    };
  }, [src]);

  return result && result.src === src ? result : null;
}
