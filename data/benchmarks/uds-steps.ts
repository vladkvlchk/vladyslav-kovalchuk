import raw from "./uds-steps.json";

// Results of the step-by-step UDS lab (bench/steps.ts, bench/export-steps-blog.ts).
// Server rows: p50 of one request at concurrency 1, median across rounds.
// Browser rows: navigation start -> products on screen, median of all page loads.

export interface StepRow {
  step: number;
  variant: string;
  kind: "direct" | "api" | "browser";
  frontend: string;
  samples: { tcp: number; uds: number };
  tcpMs: number;
  udsMs: number;
  savedMs: number;
  savedPct: number;
  tcpRangeMs: [number, number];
  udsRangeMs: [number, number];
}

/** Step 3 (the store backend): times in ms, capacity in req/s; gain is how much better UDS did. */
export interface Step3Row {
  kind: "latency" | "capacity" | "browser";
  scenario: string;
  unit: "ms" | "req/s";
  samples: { tcp: number; uds: number };
  tcp: number;
  uds: number;
  gain: number;
  gainPct: number;
  tcpRange: [number, number];
  udsRange: [number, number];
}

export interface StepsPlatform {
  env: { os: string; cpu: string; cores: number; node: string; workMs: number; rttMs: number; date: string };
  rows: StepRow[];
  step3: Step3Row[] | null;
}

export const steps = raw as unknown as { generatedAt: string; macos: StepsPlatform | null; linux: StepsPlatform | null };

export function step3Row(data: StepsPlatform, kind: Step3Row["kind"], scenario: string): Step3Row | undefined {
  return data.step3?.find((r) => r.kind === kind && r.scenario === scenario);
}

export function stepRow(data: StepsPlatform, step: number, variant: string, kind: StepRow["kind"], frontend: string): StepRow | undefined {
  return data.rows.find((r) => r.step === step && r.variant === variant && r.kind === kind && r.frontend === frontend);
}
