// What stands in the harbour at a moment, as a scene and in numbers. Both pages and the phone show the same.
import { chart, type Chart, sign, type ChartWhole } from "@fitzzero/quickdraw-ui/chart";
import { type SceneOptions, scene, type Scene, type Tower } from "@fitzzero/quickdraw-ui/scene";
import type { Sketch } from "@fitzzero/quickdraw-ui/sketch";
import {
  EARLIER_TODAY,
  KINDS,
  laterThan,
  MOST_EACH,
  MOST_POWER,
  MOST_WEIGHT,
  PLOTS,
  wave,
  WORK,
  type Work,
} from "./numbers";
import type { Does, State } from "./state";

export const weightOf = (tons: number): string =>
  tons < 1 ? `${Math.round(tons * 1000)} kg` : `${tons.toFixed(1)} t`;
/** What the thing does, and on which plot it stands. */
export const aboutOf = ({ about, on }: Work): string =>
  `${about} · ${PLOTS.find(({ id }) => id === on)?.name ?? ""}`;
/** What there is at a moment, with its sums. */
export interface Moment {
  readonly beat: number;
  readonly work: readonly Work[];
  readonly power: number;
  readonly weight: number;
}
const sumOf = (work: readonly Work[], of: (one: Work) => number): number =>
  work.reduce((all, one) => all + of(one), 0);
let last: Moment | undefined;
let when = "";
/** Right now, or at a moment of the day that somebody plays. The same moment is the same object, so no row runs for nothing. */
export function momentAt({ quarter, beat }: State): Moment {
  const asked = `${quarter} ${beat}`;
  if (!last || when !== asked) {
    const work = quarter === undefined ? laterThan(WORK, beat) : (EARLIER_TODAY[quarter] ?? []);
    const sums = {
      power: sumOf(work, ({ power }) => power),
      weight: sumOf(work, (one) => one.weight),
    };
    [last, when] = [{ beat, work, ...sums }, asked];
  }
  return last;
}
/** Only the kind that somebody has chosen, with the thing on top that uses the most. */
export const seenAt = (now: State): readonly Work[] =>
  momentAt(now)
    .work.filter(({ kind }) => !now.kind || kind === now.kind)
    .sort((one, other) => other.power - one.power);

/** All that a thing says, for whoever can't see it. */
export const saysOf = ({ name, power, weight }: Work): string =>
  `${name}, ${power.toFixed(2)} kilowatts, ${weightOf(weight)}`;
const towerOf = (one: Work): Tower => {
  const { id, name, kind, on, power, weight, calls } = one;
  return {
    ...{ id, name, on, calls, floor: weight, high: power, says: saysOf(one) },
    kind: kind === "unnamed" ? undefined : kind,
  };
};
/** Floor is weight, and height is power. Whoever presses something goes into the power of its kind. */
export function sceneOf(
  now: State,
  does: Does,
  own: Pick<SceneOptions, "within" | "words" | "named">,
): Scene {
  const work = seenAt(now);
  const kinds = new Map(work.map(({ id, kind }) => [id, kind]));
  return scene({
    ...{ says: "The harbour: floor is weight, height is power", most: MOST_EACH, ...own },
    // Most of them take hardly any power, and one still has to see them.
    grows: "root",
    ...{ plots: PLOTS, things: work.map(towerOf), canTurn: true, chosen: now.thing },
    stand: { around: -34, above: 37 },
    onPoint: (id) => does.set(() => ({ pointed: id === undefined ? undefined : String(id) })),
    onPress: (id) => {
      const kind = kinds.get(String(id));
      if (kind === undefined || kind === "unnamed") {
        does.set(() => ({ thing: String(id), isAsked: true }));
      } else {
        does.go({ page: "power", path: ["day-0", kind], view: { chosen: id } });
      }
    },
  });
}

/** How much of all that each kind has. What nobody knows counts as the rest. */
const sharesOf = (work: readonly Work[], most: number, of: (one: Work) => number): ChartWhole => ({
  most,
  parts: KINDS.map(({ id }) => ({
    ...{ id, kind: id },
    value: sumOf(
      work.filter(({ kind }) => (kind === "unnamed" ? "rest" : kind) === id),
      of,
    ),
  })),
});
/** One of the tiles beside the scene. */
export interface Tile {
  readonly id: string;
  readonly says: (moment: Moment) => string;
  readonly about: (moment: Moment) => string;
  readonly parts?: (moment: Moment) => ChartWhole;
}
export const TILES: readonly Tile[] = [
  {
    id: "Power",
    says: ({ power }) => `${Math.round((power / MOST_POWER) * 100)} %`,
    about: ({ power }) => `${power.toFixed(1)} of ${MOST_POWER} kW`,
    parts: ({ work }) => sharesOf(work, MOST_POWER, (one) => one.power),
  },
  {
    id: "Weight",
    says: ({ weight }) => weightOf(weight),
    about: () => `of ${MOST_WEIGHT} t`,
    parts: ({ work }) => sharesOf(work, MOST_WEIGHT, (one) => one.weight),
  },
  { id: "Water", says: () => "1.2 m³/s", about: () => "0.3 in, 0.9 out" },
  { id: "Wind", says: () => "12 m/s", about: () => "gusts of 20" },
];
/** The last two minutes. With each new number, all of it moves on by one. */
export const lineOf = ({ id }: Tile, { beat }: Moment): Chart =>
  chart({
    ...{ says: `${id} in the last two minutes`, most: 1, isSmall: true, from: beat * 2, step: 2 },
    lanes: [
      {
        id,
        name: id,
        of: wave(
          TILES.findIndex((tile) => tile.id === id),
          beat,
        ),
      },
    ],
  });
/** The color of a kind, before a name. */
export const signOf = (kind: Work["kind"]): Sketch =>
  sign({ most: 1, parts: [{ id: kind, kind, value: 1 }] });
