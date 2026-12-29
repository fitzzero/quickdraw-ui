// What a whole is made of, for whatever shows that at one moment: a ring, a meter, and the sign before a name. Each part has
// the same color as its lane in the chart.
import { inksOf } from "#chart/inks";
import type { Id } from "#engine/list";
import { isNumber } from "#sketch/sound";
import type { Color, Paper } from "#skin/skin";

export interface ChartPart {
  readonly id: Id;
  /** Which kind of thing it is. The look has a color for each. */
  readonly kind?: string;
  /** Without anything, nobody has measured. */
  readonly value: number | null;
}
export interface ChartWhole {
  /** What one sees there in a few words, for whoever can't see it. Beside its numbers, nobody has to hear that. */
  readonly says?: string;
  /** The most that there can be. */
  readonly most: number;
  /** In the same order as the lanes of their chart, because that says their colors. */
  readonly parts: readonly ChartPart[];
  /** As in the chart: days have other colors than kinds of things. */
  readonly depth?: "each" | "days" | "weeks" | "months";
  /** One sees only this one of them. */
  readonly only?: Id;
  /** Somebody has chosen this one. */
  readonly chosen?: Id | undefined;
}
export interface Seen {
  readonly id: Id;
  readonly ink: Color;
}
export function wholeOf({ most, parts, depth = "each", only }: ChartWhole): {
  readonly ids: readonly Id[];
  /** From 0 to 1. */
  readonly shares: readonly number[];
  readonly inks: (paper: Paper) => readonly Seen[];
  readonly key: string;
} {
  const isSeen = ({ id }: ChartPart): boolean => only === undefined || only === id;
  const seen = parts.filter(isSeen);
  const lanes = parts.map(({ id, kind }) => ({
    id,
    name: "",
    of: [],
    ...(kind !== undefined && { kind }),
  }));
  return {
    ids: seen.map(({ id }) => id),
    shares: seen.map(({ value }) =>
      isNumber(value) && isNumber(most) ? Math.min(1, Math.max(0, value / (most || 1))) : 0,
    ),
    inks: (paper) => {
      const all = inksOf({ lanes, depth }, paper);
      return parts.flatMap((part, k) =>
        isSeen(part) ? { id: part.id, ink: all[k] ?? paper.ink } : [],
      );
    },
    key: `${depth} ${only ?? ""} ${parts.map(({ kind }) => kind).join(" ")}`,
  };
}
