// What a picture has more once something in it has come toward the hand. Without any browser: every letter is 8 pixels wide.
import { expect, it } from "vitest";
import { button, column, drawing, field, picture, row, screen, text } from "#draw/index";
import { type Fixture, layPage } from "#engine/fixture";
import type { Come, Pose, Shot } from "#engine/flesh";
import { Composer } from "#engine/frame";
import type { Part } from "#engine/given";
import { Lights } from "#engine/lights";
import { drawPart, newDrawn, type Pen } from "#engine/part";
import { PLACE } from "#engine/places";
import { PICTURE, SHAPE } from "#engine/shape";
import { asLook } from "#flesh/dress";
import { Tailor } from "#flesh/dresser";
import { kindOf } from "#flesh/numbers";
import { bones } from "#skin/bones";
import type { Degrees, Skin } from "#skin/skin";
import { dress } from "#solid/dress";
import { onto } from "#solid/lean";
import { type Doing, raise } from "#solid/raise";
import { turnedPose, turnOf } from "#solid/turned";

const Page = drawing({
  Home: screen({
    Save: button("Save").high(40),
    Cards: column.rest.scrolls({
      Card: column.many.high(200)({
        Name: text,
        Note: field("A note").high(80),
        Tags: row({ Tag: button.many }),
        Go: button("Go").high(40),
      }),
    }),
  }),
});
const WHITE = 0xffffffff;
const { paper, words } = asLook(bones);
const LOOK = {
  ...{ name: "x", words, paper: { ...paper, depths: [0] }, behind: { fill: WHITE } },
  kinds: {
    ...{ button: { fill: WHITE, thick: 4 }, field: { fill: WHITE }, screen: { pad: 0 } },
  },
  many: { fill: WHITE, thick: 6 },
} as const;
const skin: Skin = dress(Page, LOOK);
/** The same, with the list as a panel that stands at an angle. */
const turnedBy = (right: Degrees): Skin =>
  dress(Page, { ...LOOK, boxes: { Cards: { turned: { right } } } });
const PHONE = { wide: 400, high: 500 };
const nothing = (): void => undefined;
const newPage = (on: Skin = skin): Fixture =>
  layPage(Page, "Home", PHONE, {
    skin: on,
    values: {
      Save: nothing,
      Card: {
        items: [1, 2, 3],
        row: (id: number) => ({
          ...{ Name: `Card ${id}`, Note: { value: "one\ntwo", onType: nothing }, Go: nothing },
          Tag: {
            items: ["a", "b"],
            row: (says: string) => ({ says, onPress: nothing }),
            shared: undefined,
          },
        }),
        shared: undefined,
      },
    },
  });
/** Writes each line of a box as one shape. In a field, somebody has written two, and they roll in it. */
const pen: Pen = {
  write: ({ x, y, words: all }, { at, place, rolls }, ink, shapes) => {
    const lines = rolls === undefined ? [all[at] ?? ""] : ["one", "two"];
    for (const [k, line] of lines.entries()) {
      const [wide, high] = [line.length * 8, 20];
      const rect = { x: x[at] ?? 0, y: (y[at] ?? 0) + k * high, wide, high };
      shapes.picture(rect, { u: 0, v: 0, wide, high }, rolls ?? place, { ink });
    }
  },
  ...{ name: nothing, begin: nothing, oldest: () => 0, gone: () => 0 },
};
/** The picture of a page that is scrolled so far. */
function shoot({ part, rowsAt, find }: Fixture, by = 0, sketched?: Lights): Shot {
  const dresser = new Tailor(skin.paper);
  dresser.begin(0, false);
  const parts: Shot["parts"][number][] = [];
  const homes = new Map<Part, Shot["parts"][number]["home"]>();
  const composer: Composer = new Composer({
    sketchedIn: () => sketched,
    drawnOf: (one) => {
      const drawn = newDrawn();
      const isSketched: Pen["isSketched"] = (_, { box }) => box.name === "Look" && !!sketched;
      drawPart(one, skin.paper, { ...pen, dresser, isSketched }, drawn, -1);
      parts.push({ part: one, first: composer.places.count, home: homes.get(one) });
      return drawn;
    },
    rowsOf: (one, at) => {
      const rows = rowsAt(one, at);
      rows.forEach((each) => homes.set(each, { part: one, at }));
      return rows;
    },
    scrolledTo: (one, at) => (one === part && at === find("Cards").at ? by : 0),
  });
  const clip = { left: 0, top: 0, right: PHONE.wide, bottom: PHONE.high, round: 0 };
  composer.add(part, { x: 0, y: 0, scale: 1, clip });
  return { shapes: composer.shapes, places: composer.places, parts };
}
/** For each shape its box, and its row in the table of places. */
const placesIn = ({ shapes }: Shot): readonly (readonly [tag: number, place: number])[] =>
  Array.from({ length: shapes.count }, (_, shape) => {
    const word = shapes.words[shape * SHAPE + 5] ?? 0;
    return [word >>> 20, word & 0xffff];
  });
const rowIn = ({ places }: Shot, at: number): readonly number[] => [
  ...places.data.subarray(at * PLACE, (at + 1) * PLACE),
];
type Comes = readonly (readonly [part: Part, all: Readonly<Record<number, Come>>])[];
const lift = (
  shot: Shot,
  comes: Comes,
  much = 1,
  hand: Partial<Doing> = {},
): ReturnType<typeof raise> => {
  const known = new Map(
    comes.map(([part, all]) => [
      part,
      new Map(Object.entries(all).map(([at, come]) => [Number(at), come] as const)),
    ]),
  );
  return raise(shot, { comeOf: (part) => known.get(part), mouse: undefined, much, ...hand });
};
/** The part of the shapes that belongs to a part of the page. */
const own = (shot: Shot, before: ReturnType<typeof placesIn>, part: Part): readonly number[] => {
  const { first } = shot.parts.find((one) => one.part === part) as Shot["parts"][number];
  const last = first + part.list.scrollers.length;
  return before.flatMap(([, place], shape) => (place >= first && place <= last ? [shape] : []));
};

it("leaves a picture alone in which nothing has come", () => {
  const shot = shoot(newPage());
  const [before, count] = [placesIn(shot), shot.places.count];
  expect(lift(shot, [])).toEqual([]);
  expect([placesIn(shot), shot.places.count]).toEqual([before, count]);
});

it("gives a row that comes a place of its own, with everything on it, and nothing else", () => {
  const page = newPage();
  const { part, find, rowsAt } = page;
  const [, card] = rowsAt(part, find("Cards").at + 1) as [Part, Part];
  const shot = shoot(page);
  const before = placesIn(shot);
  const raised = lift(shot, [[card, { 0: [5, 0] }]]);
  expect(raised.map((one) => [one.part, one.at])).toEqual([[card, 0]]);
  const [after, mine] = [placesIn(shot), own(shot, before, card)];
  const tags = rowsAt(card, find("Tags", card).at + 1).flatMap((tag) => own(shot, before, tag));
  expect([mine.length, tags.length]).toEqual([10, 6]);
  const moved = after.flatMap(([, place], shape) => (place === before[shape]?.[1] ? [] : [shape]));
  // Its tags are a list of their own. They go along as well.
  expect(moved).toEqual([...mine, ...tags].sort((one, other) => one - other));
  // Each still says which box it belongs to.
  expect(after.map(([tag]) => tag)).toEqual(before.map(([tag]) => tag));
  // All of these places say the same row for how it stands there: 5 pixels nearer, and so also 5 higher.
  const rows = new Set(moved.map((shape) => rowIn(shot, after[shape]?.[1] ?? 0)[9]));
  expect(rows.size).toBe(1);
  const pose = rowIn(shot, [...rows][0] ?? 0);
  const middle = 40 + 200 + 100;
  expect(pose[11]).toBe(middle);
  const [, , , , , , , , , , away = 0] = pose;
  const down = (pose[6] ?? 0) + middle * (pose[5] ?? 0);
  expect(down / away).toBeCloseTo(middle - 5, 3);
});

it("cuts a thing off where the window does, and the lines of a field also where that ends", () => {
  const page = newPage();
  const { part, find, rowsAt } = page;
  const [card] = rowsAt(part, find("Cards").at + 1) as [Part];
  /** What cuts off the row itself, and the first line in its field: first flat in the window, and then on the row. */
  const cutsAt = (by: number): readonly (readonly number[])[] => {
    const shot = shoot(page, by);
    const mine = own(shot, placesIn(shot), card);
    lift(shot, [[card, { 0: [5, 0] }]]);
    const after = placesIn(shot);
    const [face = 0] = mine;
    const line = mine.find((shape) => {
      const isWords = kindOf(shot.shapes, shape) === PICTURE;
      return isWords && after[shape]?.[0] === find("Note", card).at;
    });
    return [face, line ?? -1].flatMap((shape) => {
      const there = rowIn(shot, after[shape]?.[1] ?? 0);
      return [rowIn(shot, (there[9] ?? 0) + 1).slice(0, 4), there.slice(4, 8)];
    });
  };
  const LIST = [0, 40, 400, 500];
  const NOWHERE = [-100_000, -100_000, 100_000, 100_000];
  const [, y = 0, wide = 0, high = 0] = page.place("Note", card);
  expect([wide, high]).toEqual([390, 80]);
  // Its left side is that of the list, which doesn't go along.
  expect(cutsAt(0)).toEqual([LIST, NOWHERE, LIST, [-100_000, 40 + y, 390, 120 + y]]);
  // Now the field begins above the list, and the list cuts it off there.
  expect(cutsAt(30)).toEqual([LIST, NOWHERE, LIST, [-100_000, -100_000, 390, 90 + y]]);
});

it("cuts a leaning button inside a rounded column at the outer scrolling strip's edge", () => {
  const Nested = drawing({
    Home: screen({
      Strip: row.scrolls({
        One: column.wide(300).scrolls({ A: button("A").high(600) }),
        Two: column.wide(300).scrolls({ Go: button("Go").high(600) }),
      }),
    }),
  });
  const nestedSkin = dress(Nested, {
    ...LOOK,
    kinds: { ...LOOK.kinds, screen: { pad: 12 }, column: { round: 8 } },
  });
  const page = layPage(
    Nested,
    "Home",
    { wide: 390, high: 260 },
    { skin: nestedSkin, values: { A: nothing, Go: nothing } },
  );
  const dresser = new Tailor(nestedSkin.paper);
  dresser.begin(0, false);
  const parts: Shot["parts"][number][] = [];
  const composer: Composer = new Composer({
    drawnOf: (one) => {
      const drawn = newDrawn();
      drawPart(one, nestedSkin.paper, { ...pen, dresser }, drawn, -1);
      parts.push({ part: one, first: composer.places.count, home: undefined });
      return drawn;
    },
    rowsOf: page.rowsAt,
    scrolledTo: () => 0,
  });
  const clip = { left: 0, top: 0, right: 390, bottom: 260, round: 0 };
  composer.add(page.part, { x: 0, y: 0, scale: 1, clip });
  const shot: Shot = { shapes: composer.shapes, places: composer.places, parts };
  const go = page.find("Go").at;
  const before = placesIn(shot);
  const goShape = before.findIndex(([tag]) => tag === go);
  const twoRow = rowIn(shot, before[goShape]?.[1] ?? 0);
  // Two keeps its full unclipped rounded bounds in [4..7] and points slot 10 to Strip (right = 378).
  expect(twoRow[6]).toBeGreaterThan(378);
  expect(twoRow[10]).toBe(1);
  expect(rowIn(shot, 1).slice(4, 8)).toEqual([12, 12, 378, 248]);

  lift(shot, [[page.part, { [go]: [5, 0] }]]);
  const raisedPlace = rowIn(shot, placesIn(shot)[goShape]?.[1] ?? 0);
  const poseRow = raisedPlace[9] ?? 0;
  const cut = rowIn(shot, poseRow + 1).slice(0, 4);
  const NOWHERE = [-100_000, -100_000, 100_000, 100_000];
  // The flat window cut is Strip ∩ Two (right = 378), and flat outer places clear to NOWHERE.
  expect(cut).toEqual([twoRow[4], 12, 378, 248]);
  expect(raisedPlace.slice(4, 8)).toEqual(NOWHERE);
  expect(rowIn(shot, raisedPlace[10] ?? 0).slice(4, 8)).toEqual(NOWHERE);
});

it("lets a button go along with its row, and come further by itself", () => {
  const page = newPage();
  const { part, find, rowsAt } = page;
  const [card] = rowsAt(part, find("Cards").at + 1) as [Part];
  const go = find("Go", card).at;
  const shot = shoot(page);
  const before = placesIn(shot);
  const raised = lift(shot, [[card, { [go]: [4, 0], 0: [5, 0] }]]);
  // The outer one comes first, and each only says what it does itself.
  expect(raised.map(({ at }) => at)).toEqual([0, go]);
  expect(raised.map(({ pose }) => Math.round(-(pose[5] ?? 0)))).toEqual([5, 4]);
  const mine = own(shot, before, card);
  const poseOf = (tag: number): readonly number[] => {
    const shape = mine.find((one) => before[one]?.[0] === tag) ?? -1;
    return rowIn(shot, rowIn(shot, placesIn(shot)[shape]?.[1] ?? 0)[9] ?? 0);
  };
  const upBy = (tag: number, y: number): number => {
    const pose = poseOf(tag);
    return y - (y * (pose[5] ?? 0) + (pose[6] ?? 0)) / (pose[10] ?? 1);
  };
  const [, y = 0, , h = 0] = page.place("Go", card);
  const middle = 40 + y + h / 2;
  // The row is a bit larger as well, so its lower part goes up a bit less.
  expect(upBy(0, 40 + 100)).toBeCloseTo(5, 3);
  expect(upBy(go, middle) - upBy(0, middle)).toBeCloseTo(4, 1);
});

it("does all of that only halfway on the way to another look, and is flat where that begins", () => {
  const page = newPage();
  const save: Comes = [[page.part, { [page.find("Save").at]: [6, 0] }]];
  const upBy = (much: number): number => {
    const [one] = lift(shoot(page), save, much);
    return Math.round(-(one?.pose[5] ?? 0) * 100) / 100;
  };
  expect([upBy(0) + 0, upBy(0.5), upBy(1)]).toEqual([0, 2.99, 5.96]);
});

it("goes on from how far a box had come in the look before, and never jumps there", () => {
  const page = newPage();
  const { at } = page.find("Save");
  /** How far it is above its place, by what it was in the look before, and by what it is in this one. */
  const upBy = (came: Come | undefined, come: Come | undefined, part: number, much = 1): number => {
    const cameOf = (): ReadonlyMap<number, Come> => new Map(came ? [[at, came]] : []);
    const way = { part, listOf: () => page.part.list, cameOf };
    const [one] = lift(shoot(page), come ? [[page.part, { [at]: come }]] : [], much, { way });
    return Math.round(-(one?.pose[5] ?? 0) * 10) / 10 + 0;
  };
  const [low, up]: readonly [Come, Come] = [
    [-3, 0],
    [6, 0],
  ];
  const parts = [0, 0.5, 1];
  // It lies low in only one of the two, or in both of them.
  expect(parts.map((part) => upBy(low, undefined, part))).toEqual([-3, -1.5, 0]);
  expect(parts.map((part) => upBy(undefined, low, part))).toEqual([0, -1.5, -3]);
  expect(parts.map((part) => upBy(low, low, part))).toEqual([-3, -3, -3]);
  expect(parts.map((part) => upBy(low, up, part))).toEqual([-3, 1.5, 6]);
  // In the next look, nothing stands out at all. So whoever has done that in this one lets it go back.
  expect(parts.map((part) => upBy(low, low, part, 0))).toEqual([-3, -1.5, 0]);
});

it("cuts a thing off the same way, however full the table of places is by then", () => {
  const clip = { left: 0, top: 0, right: 1, bottom: 1, round: 0 };
  // It gets a larger one with each 256 places, and that can be in the middle of all this.
  for (let count = 250; count <= 257; count++) {
    const page = newPage();
    const { part, find, rowsAt } = page;
    const [card] = rowsAt(part, find("Cards").at + 1) as [Part];
    const shot = shoot(page);
    const [face = 0] = own(shot, placesIn(shot), card);
    while (shot.places.count < count) {
      shot.places.add(0, 0, 1, clip);
    }
    lift(shot, [[card, { 0: [5, 0] }]]);
    const there = rowIn(shot, placesIn(shot)[face]?.[1] ?? 0)[9] ?? 0;
    expect(rowIn(shot, there + 1).slice(0, 4), `${count} places`).toEqual([0, 40, 400, 500]);
  }
});

it("takes along what code draws on a thing, at its own place", () => {
  const Shown = drawing({
    Home: screen({
      Cards: column.rest.scrolls({
        Card: column.many.high(200)({ Name: text, Look: picture.high(60) }),
      }),
    }),
  });
  const values = {
    Card: { items: [1, 2], row: (id: number) => ({ Name: `Card ${id}` }), shared: undefined },
  };
  const page = layPage(Shown, "Home", PHONE, { skin, values });
  const [first, second] = page.rowsAt(page.part, page.find("Card").at) as [Part, Part];
  const { at } = page.find("Look", first);
  const lights = new Lights();
  lights.tag = at;
  lights.line(
    [
      [0, 0],
      [10, 5],
      [20, 0],
    ],
    { ink: 0xff0000ff },
  );
  const shot = shoot(page, 0, lights);
  const before = placesIn(shot);
  /** Its own place in a row comes right after the one of that row. */
  const [placeIn, otherIn] = [first, second].map(
    (card) => (shot.parts.find(({ part }) => part === card)?.first ?? 0) + 1,
  ) as [number, number];
  expect(before.filter(([, place]) => place === placeIn)).toHaveLength(3);
  lift(shot, [[first, { 0: [8, 0] }]]);
  const after = placesIn(shot);
  const moved = before.flatMap(([, place], k) => (place === placeIn ? [after[k]?.[1] ?? 0] : []));
  expect(new Set(moved).size).toBe(1);
  // It stands where it did, on the same thing as the words beside it.
  const [now, was] = [rowIn(shot, moved[0] ?? 0), rowIn(shot, placeIn)];
  expect(now.slice(0, 4)).toEqual(was.slice(0, 4));
  expect(now[9]).toBeGreaterThan(0);
  const beside = before.findIndex(([, place]) => place === placeIn - 1);
  expect(rowIn(shot, after[beside]?.[1] ?? 0)[9]).toBe(now[9]);
  // What cuts off its row lies flat in the window. So nothing of that is left on the thing.
  const around = now[10] ?? 0;
  expect([was[10], around > (was[10] ?? 0)]).toEqual([placeIn - 1, true]);
  expect(rowIn(shot, around).slice(4, 8)).toEqual([-100_000, -100_000, 100_000, 100_000]);
  // The other one stays where it is.
  expect(after.filter(([, place]) => place === otherIn)).toHaveLength(3);
});

/** How each shape stands: 0 flat, 1 turned, with its words upright, and 2 with its words on it. */
const standsOf = (shot: Shot): readonly number[] =>
  placesIn(shot).map(([, place]) => {
    const pose = rowIn(shot, place)[9] ?? 0;
    return pose === 0 ? 0 : (rowIn(shot, pose)[7] ?? 0);
  });
it("lets a panel stand at its angle with all that is on it, also the rows of its lists and what is in those", () => {
  for (const [degrees, stands] of [
    [9, 2],
    [3, 1],
  ] as const) {
    const page = newPage(turnedBy(degrees));
    const { part, find, rowsAt } = page;
    const cards = rowsAt(part, find("Cards").at + 1);
    const tags = cards.flatMap((card) => rowsAt(card, find("Tags", card).at + 1));
    const shot = shoot(page);
    const before = placesIn(shot);
    const isSeen = (one: Part): boolean => shot.parts.some((each) => each.part === one);
    const on = [...cards, ...tags].filter(isSeen).flatMap((one) => own(shot, before, one));
    const raised = lift(shot, []);
    expect(raised.map(({ at }) => at)).toEqual([find("Cards").at]);
    const all = standsOf(shot);
    expect(on.length).toBeGreaterThan(20);
    expect(new Set(on.map((shape) => all[shape]))).toEqual(new Set([stands]));
    // The button above it is a thing by itself, and lies flat.
    const save = before.flatMap(([tag, place], shape) =>
      place === 0 && tag === find("Save").at ? [shape] : [],
    );
    expect(new Set(save.map((shape) => all[shape]))).toEqual(new Set([0]));
  }
});
it("lies flat when somebody wants that, and is on its way between two looks", () => {
  const page = newPage(turnedBy(9));
  const degreesAt = (hand: Partial<Doing>): number => {
    const [one] = lift(shoot(page), [], 1, hand);
    // How much nearer one side is, says by how much it stands turned.
    return (Math.asin((one?.pose[6] ?? 0) * 1500) * 180) / Math.PI;
  };
  expect(lift(shoot(page), [], 1, { isFlat: true })).toEqual([]);
  expect(degreesAt({})).toBeCloseTo(9, 3);
  const before = newPage().part.list;
  expect(degreesAt({ way: { part: 1 / 3, listOf: () => before } })).toBeCloseTo(3, 3);
  // The same look comes once more, as a wave, and goes on from there.
  const again = { part: 0, listOf: () => page.part.list };
  expect(degreesAt({ way: { ...again, wave: [0, 0, 1] } })).toBeCloseTo(3, 3);
  expect(degreesAt({ way: again })).toBeCloseTo(9, 3);
});
it("brings a row toward the mouse as if the panel lay flat, and all of that at its angle", () => {
  const [page, plain] = [newPage(turnedBy(9)), newPage()];
  const comes = ({ part, find, rowsAt }: Fixture): Comes => {
    const [, card] = rowsAt(part, find("Cards").at + 1) as [Part, Part];
    return [[card, { 0: [8, 4] }]];
  };
  // Where the mouse is on the row while that lies flat, and where one sees the same spot on the panel.
  const [x, y] = [330, 300];
  const [flat] = lift(shoot(plain), comes(plain), 1, { mouse: [x, y] });
  const [panel] = lift(shoot(page), []);
  const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0, g = 0, h = 0, i = 1] = placedAt(panel?.pose);
  const by = g * x + h * y + i;
  const mouse = [(a * x + b * y + c) / by, (d * x + e * y + f) / by] as const;
  expect(Math.hypot(mouse[0] - x, mouse[1] - y)).toBeGreaterThan(3);
  const raised = lift(shoot(page), comes(page), 1, { mouse });
  expect(raised).toHaveLength(2);
  // The row says only what it does itself, so that its element can say the same on the one of the panel.
  raised[1]?.pose.forEach((one, k) => expect(one).toBeCloseTo(flat?.pose[k] ?? 0, 4));
});
/** The panel on the page: it's 400 wide and 460 high, below a button of 40. */
const placedAt = (pose: Pose = []): Pose => {
  const [x, y] = [200, 40 + 460 / 2];
  return onto(onto([1, 0, x, 0, 1, y, 0, 0, 1], pose), [1, 0, -x, 0, 1, -y, 0, 0, 1]);
};
it("turns a panel around its own middle, by as much as its look says", () => {
  const [one] = lift(shoot(newPage(turnedBy(9))), []);
  const turned = turnedPose(turnOf({ right: 9 }));
  one?.pose.forEach((each, k) => expect(each).toBeCloseTo(turned[k] ?? 0, 8));
});
