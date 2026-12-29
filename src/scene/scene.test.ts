// What an app gets back for a scene: rows for its names, the words for a screen reader, and a button that turns it.
import { expect, it, vi } from "vitest";
import type { Id } from "#engine/list";
import { HARBOUR } from "#scene/fixture";
import type { SceneOptions, Plot, Tower } from "#scene/given";
import { scene as sceneOf } from "#scene/scene";
import { thingTold, toldFor, toldOf } from "#scene/told";
import { inside } from "#sketch/fixture";

const scene = inside(sceneOf);

it("gives the same rows for the same names, so none of them runs for nothing", () => {
  // An app makes all of it anew for each picture. A row only runs when its item is another object, or when somebody has chosen
  // another one.
  const again = (more: Partial<SceneOptions> = {}): SceneOptions => ({
    ...HARBOUR,
    things: HARBOUR.things.map((one) => ({ ...one })),
    ...more,
  });
  const [one, other] = [scene(again()), scene(again())];
  const itemsIn = ({ names, marks }: typeof one): readonly unknown[] => [
    ...(names.items ?? []),
    ...(marks.items ?? []),
  ];
  const isKept = (all: readonly unknown[]): readonly boolean[] =>
    itemsIn(one).map((item) => all.includes(item));
  expect(one.names.items?.map(({ id }) => id)).toEqual(HARBOUR.things.map(({ id }) => id));
  expect(isKept(itemsIn(other))).not.toContain(false);
  expect(other.names.shared).toBe(one.names.shared);
  // Other numbers are no other names. When one goes, all others stay, and one with another name is another one.
  const [gone, ...left] = HARBOUR.things;
  const less = again({ things: left.map((thing) => ({ ...thing, calls: true })) });
  expect(isKept(itemsIn(scene(less))).filter((is) => !is)).toHaveLength(1);
  const renamed = again({ things: [{ ...gone, name: "Another" } as Tower, ...left] });
  expect(isKept(itemsIn(scene(renamed))).filter((is) => !is)).toHaveLength(1);
  expect(scene(again({ chosen: "ferry" })).names.shared).not.toBe(one.names.shared);
});

it("lets somebody press a name as they press the thing", () => {
  const onPress = vi.fn<(id: Id) => void>();
  const { names, marks } = scene({ ...HARBOUR, chosen: "ferry", onPress });
  const rows = (names.items ?? []).map((item) => names.row(item, names.shared));
  expect(rows.map(({ says }) => says)).toEqual(HARBOUR.things.map(({ name }) => name));
  expect(rows.map(({ on }) => on)).toEqual(HARBOUR.things.map(({ id }) => id === "ferry"));
  rows[1]?.onPress();
  expect(onPress.mock.calls).toEqual([[HARBOUR.things[1]?.id]]);
  expect((marks.items ?? []).map((one) => marks.row(one, marks.shared))).toEqual(["Pier", "Yard"]);
});

it("calls what an app says right now, also from a row that an older scene has made", () => {
  const [first, second] = [vi.fn<(id: Id) => void>(), vi.fn<(id: Id) => void>()];
  const older = scene({ ...HARBOUR, onPress: first });
  const live = older.open();
  const [item] = older.names.items ?? [];
  const row = item && older.names.row(item, older.names.shared);
  live.take(scene({ ...HARBOUR, onPress: second }));
  row?.onPress();
  expect([first.mock.calls, second.mock.calls]).toEqual([[], [[item?.id]]]);
});

it("tells somebody who can't see it the same things, plot by plot", () => {
  const given: SceneOptions = {
    ...{ says: "A harbour", most: 5, onPress: () => undefined },
    plots: [
      { id: "pier", name: 'The "old" pier', size: 5 },
      { id: "empty", name: "Nothing here", size: 5 },
    ],
    things: [
      { id: 1, name: "Rope", through: [[0, 0, 0]] },
      { id: 2, name: "Crane", says: "Crane, 5 <tons>", on: "pier", floor: 1, high: 1 },
      { id: 3, name: "", on: "pier", floor: 1, high: 1 },
      { id: 4, name: "Boat", on: "pier", floor: 1, high: 1 },
    ],
  };
  const html = toldOf(given);
  // Whatever stands on no plot comes last, and what has no name isn't there. Each says for which thing it stands.
  expect(html.match(/data-told="\d"/g)).toEqual([2, 4, 1].map((id) => `data-told="${id}"`));
  expect(html).toContain('aria-label="The &quot;old&quot; pier"');
  expect(html).toContain("Crane, 5 &lt;tons");
  expect(html).not.toContain("Nothing here");
  expect(html).not.toContain("aria-disabled");
  const [last] = [...given.things].reverse();
  expect(thingTold(given, toldFor(last?.id ?? ""))).toBe(last);
  // A number and a text are two things, also when they look the same.
  expect(thingTold(given, toldFor(String(last?.id)))).toBeUndefined();
  expect(thingTold(given, undefined)).toBeUndefined();
  const { onPress: _, ...quiet } = given;
  expect(toldOf(quiet).match(/aria-disabled/g)).toHaveLength(3);
});

it("says of a plot that it's too full, or whatever an app says about it", () => {
  const thing = (id: number, floor: number): Tower => ({
    id,
    name: "Crane",
    on: "pier",
    floor,
    high: 1,
  });
  const told = (plot: Partial<Plot>, ...floors: readonly number[]): string =>
    /aria-label="([^"]*)"/.exec(
      toldOf({
        ...{ says: "", most: 5, things: floors.map((floor, id) => thing(id, floor)) },
        plots: [{ id: "pier", name: "Pier", size: 32, ...plot }],
      }),
    )?.[1] ?? "";
  expect(told({}, 20, 12)).toBe("Pier");
  expect(told({}, 20.04, 17.96)).toBe("Pier: 38 of 32, too full");
  expect(told({ size: 0.3 }, 0.1, 0.2)).toBe("Pier");
  expect(told({ size: 1200 }, 2345.6)).toBe("Pier: 2350 of 1200, too full");
  expect(told({ says: "Pier, 38 von 32 Tonnen" }, 38)).toBe("Pier, 38 von 32 Tonnen");
});

it("turns when a button says so, as soon as it's on a page", () => {
  const own = scene(HARBOUR);
  // Nobody sees it yet.
  own.turn();
  const live = own.open();
  expect(live.place?.()).toBeUndefined();
  own.turn();
  expect(live.place?.()).toEqual({ around: 0, above: 90 });
  own.turn();
  expect(live.place?.()).toBeUndefined();
});
