'use client';

import { useId, useMemo, useState, type KeyboardEvent } from 'react';

import { DeviceThumb } from '@/components/repairs/device-thumb';
import { Input } from '@/components/ui/input';
import { normalizeName } from '@/lib/apple-catalog';
import { splitDevice } from '@/lib/repairs';
import { cn } from '@/lib/utils';

const MAX_OPTIONS = 8;

/** Device search field whose suggestions show each model's picture. Free text is allowed. */
export function DevicePicker({
  value,
  onChange,
  options,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  options: string[];
  placeholder?: string;
}) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const matches = useMemo(() => {
    const words = value.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    const exact = normalizeName(value);
    return options
      .filter((option) => {
        const lower = option.toLowerCase();
        return words.every((word) => lower.includes(word)) && normalizeName(option) !== exact;
      })
      .slice(0, MAX_OPTIONS);
  }, [options, value]);

  const showList = open && matches.length > 0;
  const typed = splitDevice(value);

  function pick(option: string) {
    onChange(option);
    setOpen(false);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (!showList) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActive((index) => (index + 1) % matches.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((index) => (index - 1 + matches.length) % matches.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      pick(matches[Math.min(active, matches.length - 1)]);
    } else if (event.key === 'Escape') {
      setOpen(false);
    }
  }

  return (
    <div className="relative flex items-center gap-3">
      <DeviceThumb brand={typed.brand} model={typed.model} className="size-12" />
      <div className="relative min-w-0 flex-1">
        <Input
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          autoComplete="off"
          value={value}
          placeholder={placeholder}
          onChange={(event) => {
            onChange(event.target.value);
            setActive(0);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
        />
        {showList ? (
          <ul
            id={listId}
            role="listbox"
            className="absolute inset-x-0 top-full z-30 mt-1 max-h-96 overflow-y-auto rounded-sm border border-border bg-popover p-1 shadow-lg"
          >
            {matches.map((option, index) => {
              const device = splitDevice(option);
              return (
                <li
                  key={option}
                  role="option"
                  aria-selected={index === active}
                  // mousedown, not click: the input's blur would close the list first.
                  onMouseDown={(event) => {
                    event.preventDefault();
                    pick(option);
                  }}
                  onMouseEnter={() => setActive(index)}
                  className={cn(
                    'flex cursor-pointer items-center gap-3 rounded-sm px-2 py-1.5 text-sm',
                    index === active && 'bg-secondary',
                  )}
                >
                  <DeviceThumb brand={device.brand} model={device.model} className="size-10" />
                  <span className="truncate">{option}</span>
                </li>
              );
            })}
          </ul>
        ) : null}
      </div>
    </div>
  );
}
