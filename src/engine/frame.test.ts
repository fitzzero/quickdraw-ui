import { expect, it } from "vitest";
import { column, drawing, picture, row, screen, text } from "#draw/index";
import { BARE, type Fixture, layPage } from "#engine/fixture";
import { Composer, type Scene, type View } from "#engine/frame";
import type { Part } from "#engine/given";
import { drawPart, newDrawn, type Pen } from "#engine/part";
import { PLACE } from "#engine/places";
import { SHAPE, Shapes } from "#engine/shape";
import type { Skin } from "#skin/skin";

const pen: Pen = {
  write: () => undefined,
  name: () => undefined,
  begin: () => undefined,
  oldest: () => 0,
  gone: () => 0,
};
const SKIN: Skin = { ...BARE, kinds: { column: { round: 7 } } };
/** Ten rows of 50 in a box of 100, with a sideways strip in each. */
const tree = drawing({
  Home: screen({
    List: column.high(100).scrolls({ Chat: row.many.high(50).scrolls({ Name: text.wide(900) }) }),
  }),
});
const values = { Chat: { items: Array.from({ length: 10 }, (_, id) => id), row: () => "Name" } };
const page = (): Fixture => layPage(tree, "Home", { wide: 300, high: 200 }, { skin: SKIN, values });

/** Which rows were drawn, and what went into the frame. */
function compose(
  { part, rowsAt }: Fixture,
  scrolledTo: Scene["scrolledTo"],
  views: readonly View[],
): { composer: Composer; drawn: readonly Part[] } {
  const drawn: Part[] = [];
  const composer = new Composer({
    rowsOf: rowsAt,
    scrolledTo,
    drawnOf: (one) => {
      const now = newDrawn();
      drawPart(one, SKIN.paper, pen, now, -1);
      drawn.push(one);
      return now;
    },
  });
  for (const view of views) {
    composer.add(part, view);
  }
  return { composer, drawn };
}
const view = (scale: number, more: Partial<View> = {}): View => ({
  ...{ x: 0, y: 0, scale },
  clip: { left: 0, top: 0, right: 300 * scale, bottom: 200 * scale, round: 0 },
  ...more,
});
/** The rows of the table of places, but for the last three: those are for what leans, and for what code draws. */
const tableOf = ({ places }: Composer): readonly (readonly number[])[] =>
  Array.from({ length: places.count }, (_, k) => [
    ...places.data.subarray(k * PLACE, (k + 1) * PLACE - 3),
  ]);

it("gives what scrolls a place of its own, and draws only rows that can be seen", () => {
  const home = page();
  const { composer, drawn } = compose(home, () => 0, [view(2)]);
  expect(drawn).toHaveLength(3);
  expect(tableOf(composer)).toEqual([
    // x, y, how round, scale | what can be seen of it | how much of that
    [0, 0, 0, 2, 0, 0, 600, 400, 1],
    // The list, and what is in it. Its corners are round, so they cut off its rows.
    [0, 0, 14, 2, 0, 0, 600, 200, 1],
    // Each row, and its strip.
    ...[0, 100].flatMap((top) => [
      [0, top, 14, 2, 0, 0, 600, 200, 1],
      [0, top, 0, 2, 0, top, 580, top + 100, 1],
    ]),
  ]);
  // When one sees less of a page, one sees less of all that is in it.
  const faint = compose(home, () => 0, [view(2, { much: 0.25 })]).composer;
  expect(tableOf(faint).map((one) => one[8])).toEqual([0.25, 0.25, 0.25, 0.25, 0.25, 0.25]);
  // The page, the list, and two shapes for each row. The last one is the list's edge.
  const places = Array.from(
    { length: composer.shapes.count },
    (_, shape) => (composer.shapes.words[shape * SHAPE + 5] ?? 0) & 0xffff,
  );
  expect(Math.max(...places)).toBeLessThan(composer.places.count);
});

it("draws a row that is out of sight for as long as its shadow isn't", () => {
  const { part, rowsAt, ...home } = page();
  const [first] = rowsAt(part, home.find("Chat").at);
  const count = (reach: number, by: number): number => {
    for (const one of rowsAt(part, home.find("Chat").at)) {
      one.list = { ...one.list, reach };
    }
    return compose({ part, rowsAt, ...home }, (one) => (one === part ? by : 0), [view(1)]).drawn
      .length;
  };
  expect(first?.list.reach).toBe(0);
  // One sees 100 pixels from there on, and each row has 50. The page itself counts, too.
  expect([count(0, 155), count(20, 155), count(60, 155)]).toEqual([1 + 3, 1 + 4, 1 + 6]);
});

it("moves everything that scrolls by whole pixels of the screen", () => {
  const home = page();
  const by = (part: Part): number => (part === home.part ? 60.3 : 10.4);
  const { composer, drawn } = compose(home, by, [view(2)]);
  // The first row is gone, and a third one has come.
  const rows = home.rowsAt(home.part, home.find("Chat").at);
  expect(drawn.slice(1).map((one) => rows.indexOf(one))).toEqual([1, 2, 3]);
  const places = tableOf(composer);
  expect(places[1]?.slice(0, 2)).toEqual([0, -121]);
  expect(places.slice(2).map(([x, y]) => [x, y])).toEqual([
    ...[
      [0, -21],
      [-21, -21],
    ],
    ...[
      [0, 79],
      [-21, 79],
    ],
    ...[
      [0, 179],
      [-21, 179],
    ],
  ]);
});

it("lets a box go on where only the window cuts it off, or its round corners would stand there", () => {
  const home = page();
  // The list goes from 40 to 140, and the window ends before that. It also ends before the right side of the list.
  const clip = { left: 0, top: 0, right: 300, bottom: 120, round: 0 };
  const by = (part: Part): number => (part === home.part ? 20 : 0);
  const { composer, drawn } = compose(home, by, [view(1, { x: 30, y: 40, clip })]);
  const [whole, list, , first, , second] = tableOf(composer);
  expect(whole?.slice(4, 8)).toEqual([0, 0, 300, 120]);
  expect(list).toEqual([30, 20, 7, 1, 30, 40, 330, 140, 1]);
  // The strip in the first row begins above the list, and that cuts it off within the window.
  expect(first?.slice(4, 8)).toEqual([30, 40, 320, 70]);
  expect(second?.slice(4, 8)).toEqual([30, 70, 320, 120]);
  // But a third row begins where the window ends. So nobody asks for it.
  expect(drawn).toHaveLength(3);
});

it("keeps a rounded scroller's full bounds and points slot 10 to the outer scroller that cuts it off", () => {
  const Nested = drawing({
    Home: screen({
      Strip: row.scrolls({
        One: column.wide(300).scrolls({ A: text("A").high(600) }),
        Two: column.wide(300).scrolls({ B: text("B").high(600) }),
      }),
    }),
  });
  const skin: Skin = { ...BARE, kinds: { screen: { pad: 12 }, column: { round: 7 } } };
  const home = layPage(Nested, "Home", { wide: 390, high: 260 }, { skin, values: {} });
  const clip = { left: 0, top: 0, right: 390, bottom: 260, round: 0 };
  const composer = new Composer({
    rowsOf: home.rowsAt,
    scrolledTo: () => 0,
    drawnOf: (one) => {
      const now = newDrawn();
      drawPart(one, skin.paper, pen, now, -1);
      return now;
    },
  });
  composer.add(home.part, { x: 0, y: 0, scale: 1, clip });
  const { places } = composer;
  // Home (0), Strip (1), One (2), Two (3) — zero extra rows for 2-deep scrollers.
  expect(places.count).toBe(4);
  const rowOf = (k: number): readonly number[] => [
    ...places.data.subarray(k * PLACE, (k + 1) * PLACE),
  ];
  const [strip, two] = [rowOf(1), rowOf(3)];
  expect(strip.slice(4, 8)).toEqual([12, 12, 378, 248]);
  // Two keeps its own full rounded bounds in [4..7] and points slot 10 to Strip.
  expect(two[2]).toBe(7);
  expect(two[4]).toBeGreaterThan(300);
  expect(two[6]).toBeGreaterThan(600);
  expect(two[10]).toBe(1);
});

it("shares one auxiliary intersection row for 3-deep nested scrollers and sketches inside a cut scroller", () => {
  const Deep = drawing({
    Home: screen({
      Outer: row.scrolls({
        Side: text("Side").wide(200),
        Middle: column.wide(400).scrolls({
          Inner: column.wide(400).scrolls({ Body: text("Body").high(400) }),
          Plot: picture.wide(400).high(40),
        }),
      }),
    }),
  });
  const skin: Skin = {
    ...BARE,
    kinds: { screen: { pad: 12 }, row: { round: 6 }, column: { round: 8 }, picture: { round: 4 } },
  };
  const home = layPage(Deep, "Home", { wide: 390, high: 260 }, { skin, values: {} });
  const clip = { left: 0, top: 0, right: 390, bottom: 260, round: 0 };
  const composeWith = (isMoving: boolean): Composer => {
    const composer = new Composer({
      rowsOf: home.rowsAt,
      scrolledTo: () => 0,
      drawnOf: (one) => {
        const now = newDrawn();
        drawPart(
          one,
          skin.paper,
          { ...pen, isSketched: ({ list }, { at }) => list.cells[at]?.box.kind === "picture" },
          now,
          -1,
        );
        return now;
      },
      sketchedIn: () => {
        const own = new Shapes();
        own.box({ x: 0, y: 0, wide: 400, high: 40 }, { place: 0, fill: 0x112233ff });
        return own;
      },
    });
    composer.add(home.part, { x: 0, y: 0, scale: 1, clip, isMoving });
    return composer;
  };
  const composer = composeWith(false);
  const { places } = composer;
  // Home (0), Outer (1), Middle (2), Inner (3), Plot sketch (4), shared Outer ∩ Middle cut row (5).
  expect(places.count).toBe(6);
  const rowOf = (k: number): readonly number[] => [
    ...places.data.subarray(k * PLACE, (k + 1) * PLACE),
  ];
  const [outer, middle, inner, plot, cut] = [1, 2, 3, 4, 5].map(rowOf) as [
    readonly number[],
    readonly number[],
    readonly number[],
    readonly number[],
    readonly number[],
  ];
  expect(outer.slice(4, 8)).toEqual([12, 12, 378, 248]);
  // Middle keeps its unclipped rounded bounds and points slot 10 to Outer.
  expect(middle[2]).toBe(8);
  expect(middle[6]).toBeGreaterThan(378);
  expect(middle[10]).toBe(1);
  // Inner and Plot keep their own rounded bounds and share the auxiliary Outer ∩ Middle row (5).
  expect(inner[2]).toBe(8);
  expect(inner[6]).toBeGreaterThan(378);
  expect(inner[10]).toBe(5);
  expect(plot[2]).toBe(4);
  expect(plot[6]).toBeGreaterThan(378);
  expect(plot[10]).toBe(5);
  // Auxiliary cut row holds Outer ∩ Middle with round = 0 and positive scale at rest.
  expect(cut[2]).toBe(0);
  expect(cut[3]).toBe(1);
  expect(cut[4]).toBe(middle[4]);
  expect(cut[6]).toBe(378);
  // While moving, the auxiliary cut row keeps the negative scale sign.
  const moving = composeWith(true).places;
  expect(moving.data[5 * PLACE + 3]).toBe(-1);
});

it("doesn't round while somebody moves the page", () => {
  const { composer } = compose(page(), () => 0, [view(1.5, { x: 0.25, y: 10.1, isMoving: true })]);
  const places = tableOf(composer);
  // Below zero, the scale says that edges may stand between two pixels.
  expect(places.map(([, , , scale]) => scale)).toEqual(places.map(() => -1.5));
  expect(places[2]?.[0]).toBe(0.25);
  expect(places[2]?.[1]).toBeCloseTo(10.1, 5);
});

it("puts several pages into one frame, each at its place and in its size", () => {
  const clip = { left: 0, top: 0, right: 1000, bottom: 1000, round: 0 };
  const views = [view(1, { clip }), view(0.5, { x: 400, clip })];
  const { composer } = compose(page(), () => 0, views);
  const places = tableOf(composer);
  const half = places.length / 2;
  expect(places[0]?.slice(0, 4)).toEqual([0, 0, 0, 1]);
  expect(places[half]?.slice(0, 4)).toEqual([400, 0, 0, 0.5]);
  // The shapes are the same both times. Only the place that they point to is another one.
  const { floats, count } = composer.shapes;
  const first = floats.subarray(0, 4);
  expect(floats.subarray((count / 2) * SHAPE, (count / 2) * SHAPE + 4)).toEqual(first);
});

it("says where a page and all that scrolls in it are, for whoever keeps the shapes", () => {
  const home = page();
  const views = [view(2, { x: 30 }), view(0.5, { y: 7, isMoving: true })];
  const by = (): number => 20;
  const only = compose(home, by, []).composer;
  for (const one of views) {
    only.place(home.part, one);
  }
  expect(only.shapes.count).toBe(0);
  // Without the rows, the page has two places: its own, and that of the list which scrolls.
  const rowless = compose(home, by, views).composer;
  const [table, whole] = [tableOf(only), tableOf(rowless)];
  const half = whole.length / 2;
  expect(table).toEqual([...whole.slice(0, 2), ...whole.slice(half, half + 2)]);
});

it("draws the list with the highest row over all others in its box", () => {
  const Two = drawing({
    Home: screen({
      Message: text.many.high(20),
      Coming: text.many.high(20),
      Menu: text.many.over("Home").high(20),
    }),
  });
  const list = (words: string): object => ({ items: [...words], row: (one: string) => one });
  const home = layPage(
    Two,
    "Home",
    { wide: 300, high: 200 },
    { values: { Message: list("AB"), Coming: list("CD"), Menu: list("EF") } },
  );
  const order = (): string =>
    compose(home, () => 0, [view(1)])
      .drawn.slice(1)
      .map(({ words }) => words[0])
      .join("");
  expect(order()).toBe("ABCDEF");
  const rowOf = (name: string, nth: number): Part =>
    home.rowsAt(home.part, home.find(name).at)[nth] as Part;
  const on = (level: number): Part["glide"] => ({ x: 0, y: 0, much: 0.5, level });
  // Its rows come in the order of their levels already. Here, the last one of the first list makes room.
  rowOf("Message", 1).glide = on(2);
  expect(order()).toBe("CDABEF");
  rowOf("Coming", 1).glide = on(1);
  expect(order()).toBe("CDABEF");
  // With the same level, the later list lies over the other one, as at rest.
  rowOf("Coming", 1).glide = on(2);
  expect(order()).toBe("ABCDEF");
  // What lies on top of the box has nothing to do with that.
  rowOf("Message", 1).glide = on(3);
  rowOf("Menu", 1).glide = on(-1);
  expect(order()).toBe("CDABEF");
});

it("shows all of its ground while a page still comes, and what lies behind it", () => {
  const Home = drawing({ Home: screen({ Says: text("Hello").high(40) }) });
  const skin: Skin = {
    ...BARE,
    kinds: { screen: { fill: 0x112233ff }, text: { fill: 0x445566ff } },
  };
  const home = layPage(Home, "Home", { wide: 300, high: 200 }, { skin, values: {} });
  /** How much one sees of each shape, by its color. */
  const seenIn = (much: number, isComing: boolean): Record<string, number> => {
    const composer = new Composer({
      rowsOf: home.rowsAt,
      scrolledTo: () => 0,
      drawnOf: (one) => {
        const now = newDrawn();
        const isSketched = (part: Part, { at }: { readonly at: number }): boolean =>
          part === home.part && at === 0;
        drawPart(one, skin.paper, { ...pen, isSketched }, now, -1);
        return now;
      },
      sketchedIn: () => {
        const own = new Shapes();
        own.box({ x: 1, y: 2, wide: 3, high: 4 }, { place: 0, fill: 0x778899ff });
        return own;
      },
    });
    composer.add(home.part, view(1, { much }), isComing);
    const { shapes, places } = composer;
    return Object.fromEntries(
      Array.from({ length: shapes.count }, (_, k) => {
        const place = (shapes.words[k * SHAPE + 5] ?? 0) & 0xffff;
        const fill = (shapes.words[k * SHAPE + 7] ?? 0).toString(16);
        return [fill, places.data[place * PLACE + 8] ?? Number.NaN];
      }),
    );
  };
  const [ground, behind, words] = ["112233ff", "778899ff", "445566ff"];
  const coming = seenIn(0.25, true);
  expect([ground, behind, words].map((one) => coming[one])).toEqual([1, 1, 0.25]);
  // A page that is about to go, as in a dialog that fades, goes with all of it.
  const going = seenIn(0.25, false);
  expect([ground, behind, words].map((one) => going[one])).toEqual([0.25, 0.25, 0.25]);
});

it("gives what code draws a place at the corner of its box, before those of the rows", () => {
  const Meters = drawing({
    Home: screen({
      Chart: picture.high(40),
      List: column
        .high(100)
        .scrolls({ Barrel: row.many.high(50)({ Level: picture.wide(60).high(10) }) }),
      Late: picture.high(30),
    }),
  });
  const skin: Skin = { ...BARE, kinds: { picture: { round: 4 } } };
  const barrels = { items: [1, 2, 3], row: () => ({}) };
  const home = layPage(
    Meters,
    "Home",
    { wide: 300, high: 200 },
    { skin, values: { Barrel: barrels } },
  );
  const asked: (readonly [Part, number])[] = [];
  const composer = new Composer({
    rowsOf: home.rowsAt,
    scrolledTo: (part) => (part === home.part ? 45 : 0),
    drawnOf: (one) => {
      const now = newDrawn();
      drawPart(
        one,
        skin.paper,
        {
          ...pen,
          isSketched: ({ list }, { at }) =>
            list.cells[at]?.box.kind === "picture" || one === home.part,
        },
        now,
        -1,
      );
      return now;
    },
    sketchedIn: (part, at) => {
      asked.push([part, at]);
      const own = new Shapes();
      own.box({ x: 1, y: 2, wide: 3, high: 4 }, { place: 0, fill: 0x01010100 + at });
      return own;
    },
  });
  composer.add(home.part, view(2));
  const table = tableOf(composer);
  const [chart, late] = ["Chart", "Late"].map((name) => home.place(name));
  // The page, what scrolls in it, then what lies behind the page, and both of its pictures. They end where their boxes do.
  expect(table.slice(2, 5)).toEqual([
    [0, 0, 0, 2, 0, 0, 600, 400, 1],
    [
      0,
      (chart?.[1] ?? 0) * 2,
      8,
      2,
      0,
      (chart?.[1] ?? 0) * 2,
      600,
      ((chart?.[1] ?? 0) + 40) * 2,
      1,
    ],
    [0, (late?.[1] ?? 0) * 2, 8, 2, 0, (late?.[1] ?? 0) * 2, 600, ((late?.[1] ?? 0) + 30) * 2, 1],
  ]);
  // Whatever cuts off the place around each of them does so there as well.
  const around = (k: number): number => composer.places.data[k * PLACE + 10] ?? Number.NaN;
  expect([2, 3, 4, 6, 8, 10].map(around)).toEqual([0, 0, 0, 5, 7, 9]);
  // One has scrolled by 45, so of the first row one only sees 5 pixels, and its picture stands above that.
  const [first, second, third] = home.rowsAt(home.part, home.find("Barrel").at);
  const names = new Map([
    [home.part, "page"],
    [first, "first"],
    [second, "second"],
    [third, "third"],
  ]);
  expect(asked.map(([part, at]) => [names.get(part), part.list.cells[at]?.box.name])).toEqual([
    ["page", "Home"],
    ["page", "Chart"],
    ["page", "Late"],
    ["second", "Level"],
    ["third", "Level"],
  ]);
  // It has a place all the same, so all others stay the same ones.
  expect(table).toHaveLength(2 + 3 + 3 * 2);
  // What lies behind the page comes right after its own box, and before all others.
  const fills = Array.from({ length: composer.shapes.count }, (_, k) => [
    (composer.shapes.words[k * SHAPE + 5] ?? 0) & 0xffff,
    composer.shapes.words[k * SHAPE + 7],
  ]);
  expect(fills[0]).toEqual([2, 0x01010100]);
  expect(fills).toContainEqual([3, 0x01010100 + home.find("Chart").at]);
});
