import { sign, type ChartWhole } from "@fitzzero/quickdraw-ui/chart";
import { each, type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

type Period = "yesterday" | "week";
interface Metric {
  readonly id: string;
  readonly label: string;
  readonly now: number;
  readonly yesterday: number;
  readonly week: number;
}
const METRICS: readonly Metric[] = [
  { id: "boats", label: "Boats in port", now: 42, yesterday: 36, week: 45 },
  { id: "free", label: "Free berths", now: 8, yesterday: 8, week: 5 },
  { id: "arrivals", label: "New today", now: 7, yesterday: 10, week: 7 },
];
const WHOLE: ChartWhole = {
  most: 1,
  depth: "days",
  parts: [
    { id: "more", value: 1 },
    { id: "same", value: 1 },
    { id: "less", value: 1 },
  ],
};
interface State {
  readonly against: Period;
}

function changeWords(diff: number, against: Period): string {
  const when = against === "week" ? "a week ago" : "yesterday";
  if (diff === 0) {
    return `Same as ${when}`;
  }
  return `${Math.abs(diff)} ${diff > 0 ? "more" : "less"} than ${when}`;
}
const TileRow = (metric: Metric, against: Period): Fill<typeof Drawing, "Today.Tiles"> => {
  const diff = metric.now - metric[against];
  const only = diff > 0 ? "more" : diff < 0 ? "less" : "same";
  return {
    Label: metric.label,
    Amount: `${metric.now}`,
    Dot: sign({ ...WHOLE, only }),
    Words: changeWords(diff, against),
  };
};

export const app: Screen<State> = {
  start: () => ({ against: "yesterday" }),
  show: ({ against }, set) => {
    const isWeek = against === "week";
    return fill(Drawing, "Today", {
      Compare: {
        on: isWeek,
        onPress: () => set(() => ({ against: isWeek ? "yesterday" : "week" })),
      },
      Tiles: { ...each(METRICS, TileRow, against), says: "Today" },
    });
  },
};
