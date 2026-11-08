"use client";

import { useRef, useState } from "react";

interface Tip {
  text: string;
  x: number;
  y: number;
}

/**
 * Hover and keyboard-focus tooltips for any descendant with `data-tip`.
 * Tooltips only repeat what the labels and the data table already show.
 */
export function TooltipLayer({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<Tip | null>(null);

  function show(target: EventTarget | null, clientX?: number, clientY?: number) {
    const el = (target as HTMLElement | null)?.closest<HTMLElement>("[data-tip]");
    const root = ref.current;
    if (!el || !root) return setTip(null);
    const box = root.getBoundingClientRect();
    const mark = el.getBoundingClientRect();
    const x = (clientX ?? mark.left + mark.width / 2) - box.left;
    const y = (clientY ?? mark.top) - box.top;
    setTip({ text: el.dataset.tip ?? "", x: Math.min(Math.max(x, 80), box.width - 80), y });
  }

  return (
    <div
      ref={ref}
      className="relative"
      onPointerMove={(e) => show(e.target, e.clientX, e.clientY)}
      onPointerLeave={() => setTip(null)}
      onFocus={(e) => show(e.target)}
      onBlur={() => setTip(null)}
    >
      {children}
      {tip && (
        <div
          role="tooltip"
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-[calc(100%+10px)] whitespace-nowrap rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900 shadow-sm dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          style={{ left: tip.x, top: tip.y }}
        >
          {tip.text}
        </div>
      )}
    </div>
  );
}
