// Where a sketch wants boxes of the drawing, and where one sees them then.
import { expect, it } from "vitest";
import { button, column, drawing, each, picture, row, same, screen, text } from "#draw/index";
import { BARE, type Fixture, layPage } from "#engine/fixture";
import { Composer, type Scene, type View } from "#engine/frame";
import type { Part } from "#engine/given";
import { drawPart, newDrawn, type Pen } from "#engine/part";
import { PLACE } from "#engine/places";
import type { Point } from "#engine/shape";
import type { SketchRoom, Sketch } from "#engine/sketch";
import { sketch } from "#sketch/sketch";
import { Desk } from "#sketch/sketches";

const SIZE = { wide: 300, high: 400 };
const pen: Pen = {
  begin: () => undefined,
  oldest: () => 0,
  gone: () => 0,
  write: () => undefined,
  name: () => undefined,
};
interface Seen {
  /** What `sits` hears: how far each of them is from where it stands at rest, by its words. */
  readonly sits: ReadonlyMap<string, Point | undefined>;
  /** The places of a part in the table: x, y and how much one sees of it. */
  readonly placesOf: (part: Part) => readonly (readonly number[])[];
  readonly errors: readonly unknown[];
}
/** One picture of a page. `scrolled` says how far each of its boxes is scrolled, by their names. */
function look(
  home: Fixture,
  more: Partial<View> = {},
  scrolled: Record<string, number> = {},
): Seen {
  const [sits, errors]: [Map<string, Point | undefined>, unknown[]] = [new Map(), []];
  const firsts = new Map<Part, number>();
  const idOf = (part: Part): number => home.rowsAt(home.part, home.find("Name").at).indexOf(part);
  const desk = new Desk({
    page: () => home.part,
    listAt: (part, at) => {
      const rows = home.rowsAt(part, at);
      return { rows, idOf: (one) => rows.indexOf(one), isLong: false };
    },
    refresh: () => undefined,
    report: (error) => errors.push(error),
  });
  const scene: Scene = {
    rowsOf: home.rowsAt,
    scrolledTo: ({ list }, at) => scrolled[list.cells[at]?.box.name ?? ""] ?? 0,
    drawnOf: (part) => {
      const now = newDrawn();
      firsts.set(part, composer.places.count);
      const isSketched: Pen["isSketched"] = (one, cell) => desk.sketchIn(one, cell) !== undefined;
      drawPart(part, BARE.paper, { ...pen, isSketched }, now, -1);
      return now;
    },
    sketchedIn: (part, at) => desk.shapesIn(part, at),
    seatOf: (part, at, one) => desk.seatOf(part, at, one && idOf(one)),
    sits: (part, at, by) => sits.set(part.words[at] ?? "", by),
  };
  const composer = new Composer(scene);
  desk.begin({ time: 0, isCalm: false, isFlat: false, paper: BARE.paper }, scene);
  const clip = { left: 0, top: 0, right: SIZE.wide, bottom: SIZE.high, round: 0 };
  composer.add(home.part, { x: 0, y: 0, scale: 1, clip, ...more });
  const placesOf = (part: Part): readonly (readonly number[])[] => {
    const [first = 0, { data }] = [firsts.get(part), composer.places];
    return Array.from(
      { length: 1 + part.list.scrollers.length + part.list.placed.length },
      (_, k) => [0, 1, 8].map((number) => data[(first + k) * PLACE + number] ?? Number.NaN),
    );
  };
  return { sits, placesOf, errors };
}
const drawn = (draw: (room: SketchRoom) => void): Sketch =>
  sketch("A chart", (_, room) => draw(room));

const Chart = drawing({
  Home: screen({
    Head: text("The head").high(50),
    Lines: picture.high(200),
    Names: row({ Name: button.wide(60).high(20).many.placed }),
    Now: text("now").wide(40).high(20).placed,
  }),
});
const NAMES = ["Ada", "Ben", "Cleo"];
const page = (chart: Sketch | undefined, names = NAMES): Fixture =>
  layPage(Chart, "Home", SIZE, {
    values: {
      Lines: chart,
      Name: each(
        names.map((says, id) => ({ id, says })),
        ({ says }) => ({ says, onPress: null }),
      ),
    },
  });

it("puts a row of a list at a point, and says how far that is from where it is at rest", () => {
  const home = page(
    drawn(({ place }) => {
      place("Name", [100, 30], { id: 0, from: "left" });
      place("Name", [100, 90], { id: 2, from: "right", much: 0.5 });
      place("Now", [10, 0], { from: "top left" });
    }),
  );
  const { sits, placesOf, errors } = look(home);
  expect(errors).toEqual([]);
  const [ada, , cleo] = home.rowsAt(home.part, home.find("Name").at);
  const [, top = 0] = home.place("Lines");
  // Its left edge is at 100, and its middle 30 below the upper edge of the chart.
  expect(placesOf(ada as Part)).toEqual([[100, top + 30 - 10, 1]]);
  expect(placesOf(cleo as Part)).toEqual([[100 - 60, top + 90 - 10, 0.5]]);
  const [x = 0, y = 0] = home.place("Names");
  expect(sits.get("Ada")).toEqual([100 - x, top + 20 - y]);
  // Nobody gave this one a place.
  expect([...sits.keys()].sort()).toEqual(["Ada", "Ben", "Cleo", "now"]);
  expect(sits.get("Ben")).toBeUndefined();
  // One that stands by itself has a place in the table, beside that of its page, and still counts from there.
  const [left = 0, over = 0] = home.place("Now");
  expect(placesOf(home.part)).toEqual([
    [0, 0, 1],
    [10 - left, top - over, 1],
  ]);
  expect(sits.get("now")).toEqual([10 - left, top - over]);
});

it("lets them stand where the layout has them while nobody draws, as in the lab", () => {
  const home = page(undefined);
  const scene: Pick<Scene, "scrolledTo" | "seatOf"> = {
    scrolledTo: () => 0,
    seatOf: () => undefined,
  };
  const heard: unknown[] = [];
  const composer = new Composer({
    ...{ ...scene, rowsOf: home.rowsAt, drawnOf: () => newDrawn() },
    sits: (_, __, by) => heard.push(by),
  });
  const clip = { left: 0, top: 0, right: 300, bottom: 400, round: 0 };
  composer.place(home.part, { x: 0, y: 0, scale: 1, clip });
  expect(heard).toEqual([[0, 0]]);
});

it("only shows one whose place is in sight, wherever it is at rest", () => {
  const home = page(
    drawn(({ place }) => {
      place("Name", [-31, 10], { id: 0 });
      place("Name", [-29, 10], { id: 1 });
      place("Name", [50, 10], { id: 2, much: 0 });
    }),
  );
  const { sits } = look(home);
  expect([sits.get("Ada"), sits.get("Ben") !== undefined, sits.get("Cleo")]).toEqual([
    ...[undefined, true, undefined],
  ]);
});

it("keeps one for the keys that is only scrolled out of sight", () => {
  const Long = drawing({
    Home: screen({
      List: column.high(200).scrolls({
        SketchRoom: text.high(300),
        Lines: picture.high(100),
        Names: row.high(24)({ Name: button.wide(60).high(20).many.placed }),
      }),
      Now: text("now").wide(40).high(20).placed,
    }),
  });
  const chart = drawn(({ place }) => {
    place("Name", [90, 40], { id: 0 });
    place("Name", [90, 140], { id: 1 });
    place("Name", [90, 60], { id: 2, much: 0 });
    place("Now", [20, 60]);
  });
  const names = each(
    NAMES.map((says, id) => ({ id, says })),
    ({ says }) => ({ says, onPress: null }),
  );
  const home = layPage(Long, "Home", SIZE, {
    values: { SketchRoom: "", Lines: chart, Name: names },
  });
  const isThere = (seen: Seen): readonly boolean[] =>
    ["Ada", "Ben", "Cleo", "now"].map((name) => seen.sits.get(name) !== undefined);
  // The chart is below what one sees of the list. The second name isn't even in the chart, and nobody can scroll to that.
  expect(isThere(look(home))).toEqual([true, false, false, true]);
  // From there, one sees it all the same.
  expect(isThere(look(home, {}, { List: 250 }))).toEqual([true, true, false, true]);
});

it("goes along with what draws, also when that scrolls, and with a page that somebody makes larger", () => {
  const Long = drawing({
    Home: screen({
      List: column.high(200).scrolls({ SketchRoom: text.high(100), Lines: picture.high(500) }),
      Now: text("now").wide(40).high(20).placed,
    }),
  });
  const chart = drawn(({ place }) => place("Now", [20, 60], { from: "top left" }));
  const home = layPage(Long, "Home", SIZE, { values: { SketchRoom: "", Lines: chart } });
  const [, top = 0] = home.place("Lines");
  const at = (seen: Seen): readonly number[] => seen.placesOf(home.part).at(-1) ?? [];
  const [left = 0, over = 0] = home.place("Now");
  expect(at(look(home))).toEqual([20 - left, top + 60 - over, 1]);
  expect(at(look(home, {}, { List: 80 }))).toEqual([20 - left, top + 60 - 80 - over, 1]);
  const twice = look(home, { scale: 2 }, { List: 80 });
  expect(at(twice)).toEqual([2 * (20 - left), 2 * (top + 60 - 80 - over), 1]);
  expect(twice.sits.get("now")).toEqual([20 - left, top + 60 - 80 - over]);
});

it("keeps what is in such a box in there, also when that scrolls or draws by itself", () => {
  const Deep = drawing({
    Home: screen({
      Scene: picture.high(300),
      Tag: column
        .wide(80)
        .high(60)
        .placed({
          Meter: picture.high(10),
          List: column.high(30).scrolls({ Line: text.high(90) }),
        }),
    }),
  });
  const scene = drawn(({ place }) => place("Tag", [100, 200], { from: "top left" }));
  const values = { Scene: scene, Meter: drawn(() => undefined), Line: "one" };
  const home = layPage(Deep, "Home", SIZE, { values });
  const [left = 0, over = 0] = home.place("Tag");
  const { list } = home.part;
  // First what scrolls, and behind that what is placed.
  expect([list.scrollers, list.placed]).toEqual([
    [home.find("List").at],
    [{ at: home.find("Tag").at, around: 0 }],
  ]);
  expect(["Tag", "Meter", "List", "Line"].map((name) => home.find(name).place)).toEqual([
    ...[2, 2, 2, 1],
  ]);
  const by = [100 - left, 200 - over] as const;
  expect(look(home, {}, { List: 25 }).placesOf(home.part)).toEqual([
    [0, 0, 1],
    [by[0], by[1] - 25, 1],
    [...by, 1],
  ]);
});

it("knows the names in its own part of a page, and never mixes up two tiles", () => {
  const Tiles = drawing({
    Home: screen({
      One: same("Tile"),
      Two: same("Tile"),
      Labels: row.over("Home").at("top left")({ Label: text.wide(40).high(20).placed }),
    }),
    Tile: column({ Chart: picture.high(100), Value: text.wide(40).high(20).placed }),
  });
  const [only, both] = [
    drawn(({ place }) => place("Label", [9, 9])),
    drawn(({ place }) => place("Value", [9, 9])),
  ];
  const values = {
    One: { Chart: only, Value: "first" },
    Two: { Chart: both, Value: "second" },
    Labels: { Label: "third" },
  };
  const home = layPage(Tiles, "Home", SIZE, { values });
  const { sits } = look(home);
  // What stands on top of the page is no part of a tile. And the first tile says nothing about its own value.
  expect([sits.get("first"), sits.get("second") !== undefined, sits.get("third")]).toEqual([
    ...[undefined, true, undefined],
  ]);
});

it("knows how large each of them is", () => {
  const sizes: unknown[] = [];
  const home = page(
    drawn(({ sizeOf }) => {
      sizes.push(
        sizeOf("Name", 1),
        sizeOf("Now"),
        sizeOf("Name", 9),
        sizeOf("Name"),
        sizeOf("Head"),
      );
    }),
  );
  look(home);
  expect(sizes).toEqual([
    ...[
      { wide: 60, high: 20 },
      { wide: 40, high: 20 },
    ],
    ...[undefined, undefined, undefined],
  ]);
});
