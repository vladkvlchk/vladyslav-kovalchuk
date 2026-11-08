import { step3Row, steps, stepRow } from "@/data/benchmarks/uds-steps";
import type { Step3Row, StepRow, StepsPlatform } from "@/data/benchmarks/uds-steps";
import { BarRows } from "../bar-rows";
import type { BarRow } from "../bar-rows";
import { ChartFigure } from "../chart-figure";

// One figure per step of the article: what the server measures and what the
// user waits for, TCP vs UDS. Bars show macOS (native); the table adds the
// Linux control run.

interface StepSpec {
  title: string;
  subtitle: string;
  server: Array<{ variant: string; frontend: string; label: string; detail: string }>;
  browser: { variant: string; frontends: Array<{ id: string; label: string }> };
}

const SPECS: Record<number, StepSpec> = {
  1: {
    title: "Step 1: nginx in front of the backend",
    subtitle: "Server: one API request through nginx, p50. User: navigation start until the products are on screen, 40 ms round trip.",
    server: [
      { variant: "nginx-default", frontend: "nginx", label: "nginx, default config", detail: "new backend connection per request" },
      { variant: "nginx-keepalive", frontend: "nginx", label: "nginx + keepalive", detail: "reuses backend connections" },
    ],
    browser: { variant: "nginx-default", frontends: [{ id: "spa", label: "Single-page app" }] },
  },
  2: {
    title: "Step 2: the framework's own endpoint instead of nginx",
    subtitle:
      "Server: one request to the framework's /api/products, p50. User: navigation start until the products are on screen, 40 ms round trip. Three frameworks only to check that the framework does not change the difference.",
    server: [
      { variant: "framework-endpoints", frontend: "next", label: "Next.js route handler", detail: "app/api/products/route.js" },
      { variant: "framework-endpoints", frontend: "nuxt", label: "Nuxt server route", detail: "server/api/products.get.ts" },
      { variant: "framework-endpoints", frontend: "sveltekit", label: "SvelteKit endpoint", detail: "routes/api/products/+server.js" },
    ],
    browser: {
      variant: "framework-endpoints",
      frontends: [
        { id: "next", label: "Next.js" },
        { id: "nuxt", label: "Nuxt" },
        { id: "sveltekit", label: "SvelteKit" },
      ],
    },
  },
};

const ms = (v: number, digits: number) => `${v.toFixed(digits)} ms`;

const FRAME_MS = 1000 / 60;

/** The per-round medians of TCP and UDS overlap: the difference is not separable from run-to-run variation. */
function overlaps(a: [number, number], b: [number, number]): boolean {
  return a[0] <= b[1] && b[0] <= a[1];
}

const VARIATION = "within run-to-run variation";

function difference(row: StepRow): string {
  const abs = Math.abs(row.savedMs);
  // Paint times land on frame boundaries; a gap below one frame is not a result.
  if (row.kind === "browser" && abs < FRAME_MS) return "within one frame";
  const amount = abs < 1 ? `${Math.round(abs * 1000)} µs` : ms(abs, 2);
  if (abs < 0.0005) return "no difference";
  const text = row.savedMs > 0 ? `UDS ${amount} faster` : `UDS ${amount} slower`;
  return overlaps(row.tcpRangeMs, row.udsRangeMs) ? `${text}, ${VARIATION}` : text;
}

function rowFor(r: StepRow | undefined, label: string, detail: string | undefined, digits: number): BarRow[] {
  if (!r) return [];
  return [
    {
      label,
      detail: detail ? `${detail} · ${difference(r)}` : difference(r),
      bars: [
        { series: "tcp", value: r.tcpMs, label: ms(r.tcpMs, digits), tip: `TCP ${ms(r.tcpMs, digits)} (runs ${ms(r.tcpRangeMs[0], digits)}–${ms(r.tcpRangeMs[1], digits)})` },
        { series: "uds", value: r.udsMs, label: ms(r.udsMs, digits), tip: `UDS ${ms(r.udsMs, digits)} (runs ${ms(r.udsRangeMs[0], digits)}–${ms(r.udsRangeMs[1], digits)})` },
      ],
    },
  ];
}

function tableRows(name: string, data: StepsPlatform | null, spec: StepSpec, step: number): string[][] {
  if (!data) return [];
  const server = spec.server.map((s) => ({ r: stepRow(data, step, s.variant, "api", s.frontend), what: `Server: ${s.label}` }));
  const browser = spec.browser.frontends.map((f) => ({ r: stepRow(data, step, spec.browser.variant, "browser", f.id), what: `User: ${f.label}` }));
  const direct = stepRow(data, step, spec.server[0]!.variant, "direct", "backend");
  return [{ r: direct, what: "Backend alone (reference)" }, ...server, ...browser]
    .filter((x): x is { r: StepRow; what: string } => Boolean(x.r))
    .map(({ r, what }) => [name, what, ms(r.tcpMs, 3), ms(r.udsMs, 3), difference(r), `${r.samples.tcp} / ${r.samples.uds}`]);
}

export function UdsStepChart({ step }: { step: number }) {
  const spec = SPECS[step];
  const mac = steps.macos;
  if (!spec || !mac) return null;
  const serverRows = spec.server.flatMap((s) => rowFor(stepRow(mac, step, s.variant, "api", s.frontend), s.label, s.detail, 2));
  const browserRows = spec.browser.frontends.flatMap((f) => rowFor(stepRow(mac, step, spec.browser.variant, "browser", f.id), f.label, undefined, 1));
  const linuxNote = steps.linux ? " The Linux control run is in the table." : "";
  return (
    <ChartFigure
      title={spec.title}
      subtitle={spec.subtitle}
      legend={[{ series: "tcp" }, { series: "uds" }]}
      table={{
        head: ["Platform", "What", "TCP", "UDS", "Difference", "Samples TCP / UDS"],
        rows: [...tableRows("macOS", mac, spec, step), ...tableRows("Linux (VM)", steps.linux, spec, step)],
      }}
      note={`macOS (${mac.env.os}), ${mac.env.cpu}, Node ${mac.env.node}. The backend spends ${mac.env.workMs} ms per request, like an endpoint with a couple of database queries.${linuxNote}`}
    >
      <div className="space-y-6">
        <div>
          <div className="mb-3 text-[11px] font-medium uppercase tracking-wide text-zinc-400 dark:text-zinc-500">What the server measures</div>
          <BarRows rows={serverRows} />
        </div>
        <div>
          <div className="mb-3 text-[11px] font-medium uppercase tracking-wide text-zinc-400 dark:text-zinc-500">What the user waits for</div>
          <BarRows rows={browserRows} />
        </div>
      </div>
    </ChartFigure>
  );
}

// ─────────────── step 3: the store backend ───────────────

const STEP3_SCENARIOS = [
  { id: "list-cached", label: "Product list, cache hit", detail: "3 HTTP hops · 5 Redis round trips · 1 SQL query" },
  { id: "list-uncached", label: "Product list, cache miss", detail: "3 HTTP hops · 4 Redis round trips · 2 SQL queries" },
  { id: "checkout", label: "Checkout", detail: "4 HTTP hops · 6 Redis round trips · 11 SQL statements" },
];

function gainLabel(r: Step3Row): string {
  if (r.kind === "capacity") return `${r.gainPct >= 0 ? "+" : ""}${r.gainPct.toFixed(0)}% with UDS`;
  if (r.kind === "browser" && Math.abs(r.gain) < FRAME_MS) return "within one frame";
  const abs = Math.abs(r.gain);
  const amount = abs < 1 ? `${Math.round(abs * 1000)} µs` : ms(abs, 2);
  if (abs < 0.0005) return "no difference";
  const text = r.gain > 0 ? `UDS ${amount} faster` : `UDS ${amount} slower`;
  return overlaps(r.tcpRange, r.udsRange) ? `${text}, ${VARIATION}` : text;
}

function step3Bars(r: Step3Row, digits: number): BarRow["bars"] {
  const fmt = (v: number) => (r.unit === "req/s" ? `${Math.round(v).toLocaleString("en-US")} req/s` : ms(v, digits));
  return [
    { series: "tcp", value: r.tcp, label: fmt(r.tcp), tip: `TCP ${fmt(r.tcp)} (runs ${fmt(r.tcpRange[0])}–${fmt(r.tcpRange[1])})` },
    { series: "uds", value: r.uds, label: fmt(r.uds), tip: `UDS ${fmt(r.uds)} (runs ${fmt(r.udsRange[0])}–${fmt(r.udsRange[1])})` },
  ];
}

function step3Table(name: string, data: StepsPlatform | null): string[][] {
  if (!data?.step3) return [];
  return data.step3.map((r) => [
    name,
    `${r.kind} · ${r.scenario}`,
    r.unit === "req/s" ? Math.round(r.tcp).toLocaleString("en-US") : ms(r.tcp, 3),
    r.unit === "req/s" ? Math.round(r.uds).toLocaleString("en-US") : ms(r.uds, 3),
    gainLabel(r),
    `${r.samples.tcp} / ${r.samples.uds}`,
  ]);
}

export function UdsStep3Chart() {
  const mac = steps.macos;
  if (!mac?.step3) return null;
  const rows = (kind: Step3Row["kind"], digits: number) =>
    STEP3_SCENARIOS.flatMap((s) => {
      const r = step3Row(mac, kind, s.id);
      return r ? [{ label: s.label, detail: `${kind === "latency" ? s.detail + " · " : ""}${gainLabel(r)}`, bars: step3Bars(r, digits) }] : [];
    });
  const browserRows = [
    { id: "list", label: "Products on screen" },
    { id: "checkout", label: "Click on Buy → order confirmed" },
  ].flatMap((b) => {
    const r = step3Row(mac, "browser", b.id);
    return r ? [{ label: b.label, detail: gainLabel(r), bars: step3Bars(r, 1) }] : [];
  });
  return (
    <ChartFigure
      title="Step 3: a store backend with Postgres, PgBouncer, Redis and queues"
      subtitle="Every connection below nginx switches between TCP and a Unix socket: HTTP between services, Redis, PgBouncer and PgBouncer → Postgres."
      legend={[{ series: "tcp" }, { series: "uds" }]}
      table={{
        head: ["Platform", "What", "TCP", "UDS", "Difference", "Samples TCP / UDS"],
        rows: [...step3Table("macOS", mac), ...step3Table("Linux (VM)", steps.linux)],
      }}
      note={`macOS (${mac.env.os}), ${mac.env.cpu}, Node ${mac.env.node}.${steps.linux?.step3 ? " The Linux control run is in the table." : ""}`}
    >
      <div className="space-y-6">
        <div>
          <div className="mb-3 text-[11px] font-medium uppercase tracking-wide text-zinc-400 dark:text-zinc-500">One request at a time (p50)</div>
          <BarRows rows={rows("latency", 2)} />
        </div>
        <div>
          <div className="mb-3 text-[11px] font-medium uppercase tracking-wide text-zinc-400 dark:text-zinc-500">
            Requests per second with 32 at a time (higher is better)
          </div>
          <BarRows rows={rows("capacity", 0)} />
        </div>
        <div>
          <div className="mb-3 text-[11px] font-medium uppercase tracking-wide text-zinc-400 dark:text-zinc-500">
            What the user waits for (40 ms round trip)
          </div>
          <BarRows rows={browserRows} />
        </div>
      </div>
    </ChartFigure>
  );
}

// ─────────────── the result: time saved per request ───────────────

interface SavingRow {
  platform: string;
  label: string;
  detail: string;
  saved: number;
  /** TCP and UDS rounds overlap */
  noisy: boolean;
}

export function UdsSavingsChart() {
  const build = (name: string, data: StepsPlatform | null): SavingRow[] => {
    if (!data) return [];
    const out: SavingRow[] = [];
    const fromStep = (label: string, detail: string, r: StepRow | undefined) => {
      if (r) out.push({ platform: name, label, detail, saved: r.savedMs, noisy: overlaps(r.tcpRangeMs, r.udsRangeMs) });
    };
    fromStep("Step 1: nginx → backend", "default config", stepRow(data, 1, "nginx-default", "api", "nginx"));
    fromStep("Step 1: nginx → backend", "keepalive", stepRow(data, 1, "nginx-keepalive", "api", "nginx"));
    for (const fw of [["next", "Next.js"], ["nuxt", "Nuxt"], ["sveltekit", "SvelteKit"]] as const) {
      fromStep("Step 2: framework → backend", fw[1], stepRow(data, 2, "framework-endpoints", "api", fw[0]));
    }
    for (const s of STEP3_SCENARIOS) {
      const r = step3Row(data, "latency", s.id);
      if (r) out.push({ platform: name, label: "Step 3: store backend", detail: s.label.toLowerCase(), saved: r.gain, noisy: overlaps(r.tcpRange, r.udsRange) });
    }
    return out;
  };
  const mac = build("macOS", steps.macos);
  const linux = build("Linux (VM)", steps.linux);
  const max = Math.max(...[...mac, ...linux].map((r) => r.saved), 0.001);
  const toRows = (list: SavingRow[]): BarRow[] =>
    list.map((r) => ({
      label: r.label,
      detail: r.detail,
      bars: [
        {
          series: r.noisy ? "neutral" : "uds",
          value: Math.max(0, r.saved),
          label: `${r.saved >= 0 ? `${ms(r.saved, 3)} saved` : `${ms(-r.saved, 3)} slower`}${r.noisy ? ", within variation" : ""}`,
          tip: `${r.label}, ${r.detail}: ${r.saved >= 0 ? "UDS saved" : "UDS was slower by"} ${ms(Math.abs(r.saved), 3)} per request`,
        },
      ],
    }));
  return (
    <ChartFigure
      title="Time a Unix socket saves per request, compared with TCP"
      subtitle="p50 of one request at a time, median across rounds. Orange: every UDS round beat every TCP round. Gray: the rounds overlap, so the difference is within run-to-run variation."
      legend={[
        { series: "uds", label: "Clear difference" },
        { series: "neutral", label: "Within run-to-run variation" },
      ]}
      table={{
        head: ["Platform", "Step", "Variant", "Saved per request", "Rounds overlap"],
        rows: [...mac, ...linux].map((r) => [r.platform, r.label, r.detail, ms(r.saved, 3), r.noisy ? "yes" : "no"]),
      }}
    >
      <div className="space-y-6">
        <div>
          <div className="mb-3 text-[11px] font-medium uppercase tracking-wide text-zinc-400 dark:text-zinc-500">macOS</div>
          <BarRows rows={toRows(mac)} max={max} />
        </div>
        {linux.length > 0 && (
          <div>
            <div className="mb-3 text-[11px] font-medium uppercase tracking-wide text-zinc-400 dark:text-zinc-500">Linux (VM)</div>
            <BarRows rows={toRows(linux)} max={max} />
          </div>
        )}
      </div>
    </ChartFigure>
  );
}
