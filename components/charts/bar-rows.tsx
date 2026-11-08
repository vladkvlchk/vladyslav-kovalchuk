import type { Series } from "./chart-figure";

export interface Bar {
  series: Series;
  value: number;
  /** Text at the bar tip. */
  label: string;
  /** Tooltip text (hover and keyboard focus). */
  tip: string;
  /** The run produced no valid number: show why instead of a bar. */
  failed?: boolean;
}

export interface BarRow {
  label: string;
  detail?: string;
  bars: Bar[];
}

interface BarRowsProps {
  rows: BarRow[];
  /** Domain maximum. The largest bar uses 78% of the track, so tip labels always fit. */
  max?: number;
  /** Optional heading rows between groups: index -> heading. */
  groups?: Record<number, string>;
}

/** Horizontal bars, one row per category, thin marks with value labels at the tip. */
export function BarRows({ rows, max, groups = {} }: BarRowsProps) {
  const domain = max ?? Math.max(...rows.flatMap((r) => r.bars.map((b) => b.value)));
  return (
    <div className="grid grid-cols-1 gap-y-3 sm:grid-cols-[minmax(0,11rem)_1fr] sm:gap-x-5">
      {rows.map((row, i) => (
        <Row key={`${row.label}-${i}`} row={row} domain={domain} heading={groups[i]} />
      ))}
    </div>
  );
}

function Row({ row, domain, heading }: { row: BarRow; domain: number; heading?: string }) {
  return (
    <>
      {heading && (
        <div className="pt-3 text-[11px] font-medium uppercase tracking-wide text-zinc-400 sm:col-span-2 dark:text-zinc-500">
          {heading}
        </div>
      )}
      <div className="text-xs leading-tight sm:pt-0.5 sm:text-right">
        <span className="text-zinc-800 dark:text-zinc-200">{row.label}</span>
        {row.detail && <span className="block text-[11px] text-zinc-400 dark:text-zinc-500">{row.detail}</span>}
      </div>
      <div className="flex flex-col gap-[2px]">
        {row.bars.map((bar, j) => (
          <div key={j} className="flex items-center gap-2">
            <div
              role="img"
              tabIndex={0}
              aria-label={bar.tip}
              data-tip={bar.tip}
              className="h-2.5 shrink-0 rounded-r-[4px] outline-none transition-opacity hover:opacity-80 focus-visible:ring-2 focus-visible:ring-zinc-400"
              style={{
                width: bar.failed ? "2px" : `max(2px, ${(bar.value / domain) * 78}%)`,
                background: `var(--viz-${bar.series})`,
              }}
            />
            <span
              className={`text-[11px] tabular-nums ${
                bar.failed ? "text-zinc-400 dark:text-zinc-500" : "text-zinc-600 dark:text-zinc-300"
              }`}
            >
              {bar.label}
            </span>
          </div>
        ))}
      </div>
    </>
  );
}
