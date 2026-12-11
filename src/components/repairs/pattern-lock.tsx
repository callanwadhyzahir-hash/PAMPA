'use client';

import { useRef, useState, type PointerEvent } from 'react';
import { RotateCcw } from 'lucide-react';

import { cn } from '@/lib/utils';

const SIZE = 180;
const STEP = SIZE / 3;
const HIT_RADIUS = STEP * 0.36;

/** Dot 1..9 → center in the SVG, row by row (1 = top left, 9 = bottom right). */
function center(dot: number) {
  const index = dot - 1;
  return { x: (index % 3) * STEP + STEP / 2, y: Math.floor(index / 3) * STEP + STEP / 2 };
}

export function parsePattern(value: string | null | undefined): number[] {
  if (!value) return [];
  return value
    .split('-')
    .map(Number)
    .filter((dot) => dot >= 1 && dot <= 9);
}

function GridContent({ dots, active }: { dots: number[]; active?: boolean }) {
  const points = dots.map(center);
  return (
    <g>
      {points.length > 1 ? (
        <polyline
          points={points.map((p) => `${p.x},${p.y}`).join(' ')}
          fill="none"
          stroke="currentColor"
          strokeWidth={6}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="text-primary/70 print:text-black"
        />
      ) : null}
      {Array.from({ length: 9 }, (_, i) => i + 1).map((dot) => {
        const { x, y } = center(dot);
        const order = dots.indexOf(dot);
        const used = order >= 0;
        return (
          <g key={dot}>
            <circle cx={x} cy={y} r={used ? 15 : 9} className={cn(used ? 'fill-primary print:fill-black' : active ? 'fill-muted-foreground/40' : 'fill-muted-foreground/30 print:fill-gray-300')} />
            {used ? (
              <text x={x} y={y + 5} textAnchor="middle" className="fill-primary-foreground text-[14px] font-semibold print:fill-white">
                {order + 1}
              </text>
            ) : null}
          </g>
        );
      })}
    </g>
  );
}

/** Read-only pattern with the order of each dot, for the order detail and the printed label. */
export function PatternView({ value, className }: { value: string | null | undefined; className?: string }) {
  return (
    <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className={cn('size-28', className)} aria-hidden>
      <GridContent dots={parsePattern(value)} />
    </svg>
  );
}

/**
 * The customer (or the clerk) draws the unlock pattern with the finger or the
 * mouse, like on the phone. Value: "1-5-9-6".
 */
export function PatternInput({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const ref = useRef<SVGSVGElement>(null);
  const [drawing, setDrawing] = useState(false);
  const dots = parsePattern(value);

  function dotAt(event: PointerEvent<SVGSVGElement>): number | null {
    const box = ref.current?.getBoundingClientRect();
    if (!box) return null;
    const x = ((event.clientX - box.left) / box.width) * SIZE;
    const y = ((event.clientY - box.top) / box.height) * SIZE;
    for (let dot = 1; dot <= 9; dot += 1) {
      const c = center(dot);
      if (Math.hypot(c.x - x, c.y - y) <= HIT_RADIUS) return dot;
    }
    return null;
  }

  function add(event: PointerEvent<SVGSVGElement>, current: number[]) {
    const dot = dotAt(event);
    if (dot && !current.includes(dot)) onChange([...current, dot].join('-'));
  }

  return (
    <div className="flex items-end gap-3">
      <div className="rounded-lg border border-border bg-secondary/30 p-2">
        <svg
          ref={ref}
          viewBox={`0 0 ${SIZE} ${SIZE}`}
          className="size-44 touch-none select-none"
          role="img"
          aria-label={dots.length ? `Patrón de ${dots.length} puntos` : 'Dibujá el patrón'}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            setDrawing(true);
            const dot = dotAt(event);
            onChange(dot ? String(dot) : '');
          }}
          onPointerMove={(event) => {
            if (drawing) add(event, dots);
          }}
          onPointerUp={() => setDrawing(false)}
          onPointerCancel={() => setDrawing(false)}
        >
          <rect width={SIZE} height={SIZE} fill="transparent" />
          <GridContent dots={dots} active />
        </svg>
      </div>
      <div className="space-y-2 text-xs text-muted-foreground">
        <p>{dots.length ? `${dots.length} puntos` : 'Arrastrá el dedo o el mouse uniendo los puntos.'}</p>
        {dots.length && dots.length < 4 ? <p className="text-warning">Mínimo 4 puntos.</p> : null}
        {dots.length ? (
          <button type="button" className="inline-flex items-center gap-1 text-foreground hover:text-primary" onClick={() => onChange('')}>
            <RotateCcw className="size-3.5" /> Borrar
          </button>
        ) : null}
      </div>
    </div>
  );
}
