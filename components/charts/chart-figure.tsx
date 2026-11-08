import { TooltipLayer } from "./tooltip-layer";

export type Series = "tcp" | "uds" | "neutral";

export const SERIES_LABEL: Record<Series, string> = {
  tcp: "TCP loopback",
  uds: "Unix domain socket",
  neutral: "Other",
};

interface ChartFigureProps {
  title: string;
  subtitle?: string;
  legend?: Array<{ series: Series; label?: string }>;
  table: { head: string[]; rows: Array<Array<string | number>> };
  note?: string;
  children: React.ReactNode;
}

/** Title, legend, the chart, a source note, and the data table behind it. */
export function ChartFigure({ title, subtitle, legend, table, note, children }: ChartFigureProps) {
  return (
    <figure className="viz my-10 rounded-xl border border-zinc-100 p-4 sm:p-6 dark:border-zinc-800/80">
      <figcaption>
        <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100">{title}</div>
        {subtitle && <div className="mt-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">{subtitle}</div>}
      </figcaption>
      {legend && legend.length > 1 && (
        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-xs text-zinc-600 dark:text-zinc-300">
          {legend.map((item) => (
            <span key={item.series} className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: `var(--viz-${item.series})` }} />
              {item.label ?? SERIES_LABEL[item.series]}
            </span>
          ))}
        </div>
      )}
      <TooltipLayer>
        <div className="mt-5">{children}</div>
      </TooltipLayer>
      <details className="group mt-5 text-xs">
        <summary className="cursor-pointer select-none text-zinc-400 hover:text-zinc-600 dark:text-zinc-500 dark:hover:text-zinc-300">
          Show data
        </summary>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full border-collapse text-left tabular-nums">
            <thead>
              <tr>
                {table.head.map((h) => (
                  <th key={h} className="border-b border-zinc-200 py-1.5 pr-4 font-medium text-zinc-700 dark:border-zinc-700 dark:text-zinc-300">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row, i) => (
                <tr key={i}>
                  {row.map((cell, j) => (
                    <td key={j} className="border-b border-zinc-100 py-1.5 pr-4 text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      {note && <div className="mt-3 text-xs leading-relaxed text-zinc-400 dark:text-zinc-500">{note}</div>}
    </figure>
  );
}
