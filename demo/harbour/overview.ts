// What is in the harbour right now, or was at any moment of the last day: a scene of glass, and beside it the same in numbers.
import { meter } from "@fitzzero/quickdraw-ui/chart";
import { each, type Filled, fill } from "@fitzzero/quickdraw-ui/draw";
import Harbour from "./drawing";
import {
  clockAt,
  type Kind,
  KINDS,
  LOOKS,
  MOST_EACH,
  NOW,
  PLACES,
  QUARTERS,
  timeAt,
} from "./numbers";
import type { Does, State } from "./state";
import {
  aboutOf,
  lineOf,
  momentAt,
  saysOf,
  sceneOf,
  seenAt,
  signOf,
  TILES,
  weightOf,
} from "./things";

const RANGES: readonly { readonly id: string; readonly path?: readonly string[] }[] = [
  { id: "Live" },
  { id: "24 h", path: ["day-0"] },
  { id: "7 d", path: [] },
  { id: "30 d", path: ["weeks"] },
  { id: "1 y", path: ["months"] },
];
/** The same buttons stand on both pages. */
export const rangesOf = ({ page, path }: State, { go }: Does) =>
  each(
    RANGES,
    (range) => {
      const own = range.path;
      return {
        says: range.id,
        on: own ? page === "power" && path.join() === own.join() : page !== "power",
        onPress: () => go(own ? { page: "power", path: own, view: {} } : { page: "harbour" }),
      };
    },
    `${page} ${path.join()}`,
  );
const kindsOf = ({ kind }: State, { set }: Does) => {
  const all: readonly { readonly id: Kind | "all"; readonly name: string }[] = [
    { id: "all", name: "All" },
    ...KINDS,
  ];
  return each(
    all,
    ({ id, name }) => ({
      ...{ says: name, on: id === (kind ?? "all"), "Kind name": name },
      onPress: () => set(() => ({ kind: id === "all" ? undefined : id })),
      ...{ is: id === "all" ? null : "a kind", Dot: id === "all" ? undefined : signOf(id) },
    }),
    kind,
  );
};
const playOf = ({ quarter }: State, { play }: Does) => ({
  ...{ says: quarter === undefined ? "Play the day" : "Stop", on: quarter !== undefined },
  onPress: () => play(quarter === undefined),
});
const timeOf = ({ quarter }: State): string =>
  clockAt(quarter === undefined ? NOW : timeAt(quarter));
const enterFrom = ({ go }: Does) => ({
  onPress: () => go({ page: "power", path: ["day-0"], view: {} }),
});

const looks = LOOKS.map((says, id) => ({ id, says }));
const closeFrom =
  ({ set }: Does) =>
  (): void =>
    set(() => ({ isAsked: false }));

export function overviewOf(now: State, does: Does): Filled {
  const { quarter, pointed, thing } = now;
  const city = sceneOf(now, does, { within: "Stage" });
  const isPlaying = quarter !== undefined;
  return fill(
    Harbour,
    "Harbour",
    {
      ...{ Place: "Harbour", Play: playOf(now, does), Range: rangesOf(now, does) },
      Verdict: {
        says: `${LOOKS.length} things need a look`,
        onPress: () => does.set(() => ({ isAsked: true })),
      },
      Tile: each(
        TILES,
        (tile, moment) => ({
          ...{ says: `${tile.id}, ${tile.says(moment)}`, ...enterFrom(does) },
          ...{ "Tile name": tile.id, "Tile of": tile.about(moment), "Tile now": tile.says(moment) },
          is: tile.parts ? ("a whole" as const) : null,
          ...{
            "Tile parts": tile.parts && meter(tile.parts(moment)),
            "Tile line": lineOf(tile, moment),
          },
        }),
        momentAt(now),
      ),
      Kind: kindsOf(now, does),
      ...{ Thing: city.names, Plot: city.marks, Stage: isPlaying ? "a day" : null },
      Clock: timeOf(now),
      Played: meter({ most: QUARTERS, parts: [{ id: "played", value: quarter ?? 0 }] }),
      Caption: isPlaying
        ? "The last 24 hours. Escape stops them"
        : "Floor is weight, height is power, empty floor is free",
      Work: each(
        seenAt(now),
        (one, lit) => ({
          ...{ says: saysOf(one), on: one.id === lit, Sign: signOf(one.kind) },
          onPress: () =>
            does.set((last) => ({ thing: last.thing === one.id ? undefined : one.id })),
          ...{ Name: one.name, About: aboutOf(one), "Uses power": one.power.toFixed(2) },
          Weighs: weightOf(one.weight),
          Meter: meter({
            most: Math.sqrt(MOST_EACH),
            parts: [{ id: one.id, kind: one.kind, value: Math.sqrt(one.power) }],
          }),
        }),
        pointed ?? thing,
      ),
      Around: each(PLACES, ({ id, says }) => ({ "Around name": id, "Around says": says })),
      Wide: () => does.go({ page: "wall" }),
      Looks: now.isAsked
        ? {
            ...{ onClose: closeFrom(does), Done: closeFrom(does) },
            Look: each(looks, ({ says }) => ({ "Look says": says })),
          }
        : null,
    },
    { behind: city },
  );
}
/** The same for a screen on a wall, that somebody only passes by. */
export function wallOf(now: State, does: Does): Filled {
  const city = sceneOf(now, does, {
    ...{ within: "Wall stage", words: { thing: "Wall thing", plot: "Wall plot" } },
  });
  const [power, weight] = TILES.map(({ says }) => says(momentAt(now)));
  return fill(
    Harbour,
    "Wall",
    {
      ...{ "Wall time": timeOf(now), "Wall says": `${power} · ${weight}` },
      ...{ "Wall looks": `${LOOKS.length} things need a look`, "Wall back": does.back },
      ...{ "Wall thing": city.names, "Wall plot": city.marks },
    },
    { behind: city },
  );
}
export function phoneOf(now: State, does: Does): Filled {
  const city = sceneOf(now, does, {
    ...{ within: "Stage phone", named: 2, words: { thing: "Thing phone", plot: "Plot phone" } },
  });
  return fill(
    Harbour,
    "Harbour phone",
    {
      ...{ "Place phone": "Harbour", "Play phone": playOf(now, does) },
      "Tile phone": each(
        TILES.slice(0, 3),
        (tile, moment) => ({
          ...{ says: `${tile.id}, ${tile.says(moment)}`, ...enterFrom(does) },
          ...{ "Tile name phone": tile.id, "Tile now phone": tile.says(moment) },
          "Tile line phone": lineOf(tile, moment),
        }),
        momentAt(now),
      ),
      ...{ "Thing phone": city.names, "Plot phone": city.marks, "Clock phone": timeOf(now) },
      "Stage phone": now.quarter === undefined ? null : "a day",
      "Work phone": each(seenAt(now), (one) => ({
        ...{ "Sign phone": signOf(one.kind), "Name phone": one.name },
        ...{ "About phone": aboutOf(one), "Uses phone": `${one.power.toFixed(2)} kW` },
      })),
      "Looks phone": now.isAsked
        ? {
            ...{ onClose: closeFrom(does), "Done phone": closeFrom(does) },
            "Look phone": each(looks, ({ says }) => ({ "Look says phone": says })),
          }
        : null,
    },
    { behind: city },
  );
}
