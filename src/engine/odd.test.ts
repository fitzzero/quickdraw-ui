// What somebody hears about the numbers of a chart or a scene, and about boxes that cover what lies behind a page.
import { expect, it } from "vitest";
import { chart as chartOf } from "#chart/chart";
import { box, button, column, drawing, each, fill, picture, row, screen, text } from "#draw/index";
import { watcher } from "#engine/checks";
import { layPage } from "#engine/fixture";
import type { OwnSketch } from "#engine/sketch";
import { asLook, dress } from "#flesh/dress";
import type { Thing, Tower } from "#scene/given";
import { scene as sceneOf } from "#scene/scene";
import { sketch as sketchOf } from "#sketch/sketch";
import { bones } from "#skin/bones";
import { type Skin, withoutNames } from "#skin/skin";
import { inside } from "#sketch/fixture";

const chart = inside(chartOf);
const scene = inside(sceneOf);
const sketch = inside(sketchOf);

const Harbour = drawing({
  Overview: screen({
    Head: row.high(40)({ Front: button("Front") }),
    Body: row.rest({
      Stage: column.rest({
        Words: row({ Thing: button.many.placed, Plot: text.many.placed }),
        Air: box.rest,
        Low: box.high(40),
      }),
      Side: column.wide(120)({ Map: picture.high(80) }),
    }),
  }),
});
const start = asLook(withoutNames(bones));
const CLEAR = { fill: 0, edge: 0 };
/** In this look, nothing lies over the room of a scene but one thin bar. */
const look: Skin = dress(Harbour, {
  ...start,
  name: "Harbour",
  boxes: { Body: CLEAR, Stage: CLEAR, Words: CLEAR, Air: CLEAR },
});
interface Own {
  readonly map?: OwnSketch;
  readonly behind?: OwnSketch;
  readonly skin?: Skin;
}
/** What somebody hears about a page with this in a box, or behind it, one after the other. */
function said(...all: readonly Own[]): readonly string[] {
  const found: string[] = [];
  const checks = watcher((what) => found.push(what));
  for (const { map, behind, skin = look } of all) {
    const { values } = fill(Harbour, "Overview", {
      ...{ Front: () => undefined, Map: map },
      ...{ Thing: each([], () => ({ says: "", onPress: null })), Plot: each([], String) },
    });
    const { part } = layPage(Harbour, "Overview", { wide: 600, high: 500 }, { values, skin });
    const { x, y, w, h } = part;
    checks.part(part);
    checks.picture(part, (at) => [x[at] ?? 0, y[at] ?? 0, w[at] ?? 0, h[at] ?? 0], behind);
  }
  return found.map((one) => one.replace("Overview.Body.Side.", ""));
}

const day = { says: "Power of a day", most: 32, from: 0, step: 300 } as const;
const laneOf = (name: string, ...of: readonly (number | null)[]) => ({ id: name, name, of });
it("names a lane that goes below 0, or that has something else than numbers, once each", () => {
  const lanes = [
    laneOf("Cranes", 3, -4, 5, -6),
    laneOf("Boats", 1, null, Number.NaN),
    laneOf("Shops", 1, 2, null),
  ];
  const next = [laneOf("Cranes", 3, 5, -7), ...lanes.slice(1)];
  expect(
    said(...[lanes, lanes, next].map((all) => ({ map: chart({ ...day, lanes: all }) }))),
  ).toEqual([
    'Map: the lane "Cranes" has a value of -4. A chart is for amounts from 0 up, so its line is at 0 there',
    'Map: the lane "Boats" has a value of NaN. That\'s a gap in its line, as with `null`',
  ]);
  expect(said({ map: chart({ ...day, most: Number.NaN, lanes: lanes.slice(2) }) })).toEqual([
    "Map: the `most` of this chart is NaN. It counts as 0",
  ]);
});

it("names a thing or a plot of a scene that has no number, and a place to look from that is none", () => {
  const things: readonly Thing[] = [
    { id: 1, name: "Crane 2", on: "pier", floor: Number.NaN, high: 3 },
    { id: 2, name: "Ferry", on: "pier", floor: 2, high: undefined as unknown as number },
    { id: 3, name: "Rope", through: [] },
    // A server has left out what it doesn't know.
    { id: 4, name: "Boat", on: "pier", high: 1 } as Omit<Tower, "floor"> as Tower,
  ];
  const plots = [{ id: "pier", name: "Pier", size: Number.POSITIVE_INFINITY }];
  const own = scene({ says: "", most: 8, things, plots, stand: { around: Number.NaN, above: 40 } });
  expect(said({ map: own })).toEqual([
    "Map: the `around` of the `stand` of this scene is NaN. So one looks from the usual place",
    'Map: the `size` of the plot "Pier" is Infinity. It counts as 0',
    'Map: the `floor` of "Crane 2" is NaN. It counts as 0',
    'Map: the `high` of "Ferry" is undefined. It counts as 0',
    'Map: the `floor` of "Boat" is undefined. It counts as 0',
  ]);
  // Behind a page it's the same, and that belongs to the page itself.
  expect(said({ behind: own })[0]).toMatch(/^Overview: the `around`/);
});

it("says which boxes cover a scene or a chart behind a page", () => {
  const behind = scene({ says: "", most: 8, things: [], within: "Stage" });
  const covers = /: it has a fill or an edge, and lies over what is behind the page/;
  const boxesIn = (own: Own): readonly string[] =>
    said(own).flatMap((one) => (covers.test(one) ? [one.split(":")[0] ?? ""] : []));
  // In the bones, every box has a fill. A thin bar and what stands beside the scene don't cover it.
  expect(boxesIn({ behind, skin: bones })).toEqual([
    "Overview.Body",
    "Overview.Body.Stage",
    "Overview.Body.Stage.Air",
  ]);
  expect(boxesIn({ behind })).toEqual([]);
  const { boxes } = look as { readonly boxes?: Readonly<Record<string, object>> };
  expect(Object.keys(boxes ?? {}).length).toBeGreaterThan(0);
  expect(
    boxesIn({ behind: chart({ ...day, lanes: [], within: "Stage" }), skin: bones }),
  ).toHaveLength(3);
  // Whatever an app draws behind its page by itself may well be covered.
  expect(boxesIn({ behind: sketch("Clouds", () => undefined), skin: bones })).toEqual([]);
});
