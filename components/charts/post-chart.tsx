import { UdsSavingsChart, UdsStep3Chart, UdsStepChart } from "./uds/steps-charts";

// Charts a post can embed with a `[[chart:<id>]]` line.
const CHARTS: Record<string, () => React.ReactNode> = {
  "uds-step-1": () => <UdsStepChart step={1} />,
  "uds-step-2": () => <UdsStepChart step={2} />,
  "uds-step-3": UdsStep3Chart,
  "uds-savings": UdsSavingsChart,
};

export function PostChart({ id }: { id: string }) {
  const Chart = CHARTS[id];
  return Chart ? <Chart /> : null;
}
