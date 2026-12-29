// The way from one look to another, frame by frame and without any browser.
import { expect, it } from "vitest";
import { button, column, drawing, picture, row, screen, text, title } from "#draw/index";
import { type Fixture, layPage } from "#engine/fixture";
import type { Shot, Wave } from "#engine/flesh";
import { Composer } from "#engine/frame";
import type { Part } from "#engine/given";
import { layOut } from "#engine/layout";
import { Lights } from "#engine/lights";
import { type Cell, prepare } from "#engine/page";
import { drawPart, newDrawn, type Pen } from "#engine/part";
import { PLACE } from "#engine/places";
import { BEAM, LINK, MORE, type Point, type Rect, SHAPE, type Shapes } from "#engine/shape";
import { EACH, LAG, WAY, Way } from "#flesh/change";
import { asLook, dress } from "#flesh/dress";
import { Tailor } from "#flesh/dresser";
import { Index, numberOf } from "#flesh/index-of";
import { GROUND, isBeside, kindOf, type Numbers, read, WET } from "#flesh/numbers";
import { bones } from "#skin/bones";
import { inLight, type Skin } from "#skin/skin";

const Page = drawing({
  Home: screen({
    Head: row({ Logo: picture, Title: title("Chats").rest, New: button("New") }),
    List: column.rest.scrolls({ Chat: column.many.high(72)({ Name: text, About: text }) }),
  }),
});
const PHONE = { wide: 400, high: 800 };
const { paper, words } = asLook(bones);
/** One with names and crosses, light. And one without, dark, with everything at another place. */
const PAPER_SKIN = inLight(dress(Page, asLook(bones)));
const GLASS = dress(Page, {
  ...{ name: "Glass", words: { ...words, size: 17, line: 26 }, behind: { fill: 0x101010ff } },
  paper: { ...paper, ink: 0xffffffff, depths: [0] },
  kinds: {
    screen: { pad: 30, gap: 24 },
    button: { fill: 0x7c4dffff, round: 20, high: 50, glow: { soft: 20, strong: 1 } },
    picture: { fill: 0x00ff00ff, wide: 50, high: 50 },
  },
  many: { pad: 4, fill: { from: 0x222222ff, to: 0x444444ff }, line: 2, edge: 0x888888ff },
});

/** A line of words is a picture that holds only where ink is. Its corner in the store says which skin it's from. */
const penFor = (skin: Skin): Pen => {
  const write = (
    part: Part,
    at: number,
    place: number,
    shapes: Shot["shapes"],
    ink: number,
  ): void => {
    const { [at]: x = 0 } = part.x;
    const said = part.words[at] || part.list.cells[at]?.box.name || "";
    const { size, line: high } = skin.words;
    const wide = said.length * size * 0.5;
    const piece = { u: size, v: at, wide, high };
    shapes.picture({ x, y: part.y[at] ?? 0, wide, high }, piece, place, { ink });
  };
  return {
    write: (part, cell, ink, shapes) => {
      if (part.words[cell.at]) {
        write(part, cell.at, cell.place, shapes, ink);
      }
    },
    // A name has the color of its box behind it.
    name: (part, cell, shapes) => {
      const [x = 0, y = 0] = [part.x[cell.at], part.y[cell.at]];
      shapes.box({ x, y, wide: 40, high: 12 }, { place: cell.place, fill: cell.look.fill });
      write(part, cell.at, cell.place, shapes, skin.paper.names);
    },
    ...{ begin: () => undefined, oldest: () => 0, gone: () => 0 },
  };
};
const isLogo = ({ box }: Cell): boolean => box.name === "Logo";
/** Draws light into a box of the page itself, whose place is the first one. */
type Lit = (shapes: Shapes) => void;
/** The same page with another skin on, as it is now. `scrolled` says how far its chats are. */
function shoot(
  { part, rowsAt, ruler }: Fixture,
  skin: Skin,
  lit?: Lit,
  sketched?: Shapes,
  scrolled = 0,
): Shot {
  const wear = (one: Part, list: Part["list"]): void => {
    one.list = list;
    for (const cell of list.cells) {
      for (const each of cell.rows ? rowsAt(one, cell.at) : []) {
        wear(each, cell.rows ?? list);
      }
    }
  };
  wear(part, prepare(Page, "Home", skin));
  layOut(part, ruler, PHONE);
  const dresser = new Tailor(skin.paper);
  dresser.begin(0, true);
  const parts: { part: Part; first: number }[] = [];
  const isSketched = (one: Part, { at }: Cell): boolean =>
    sketched !== undefined && one === part && at === part.list.cells.findIndex(isLogo);
  const composer: Composer = new Composer({
    sketchedIn: () => sketched,
    drawnOf: (one) => {
      const drawn = newDrawn();
      drawPart(one, skin.paper, { ...penFor(skin), dresser, isSketched }, drawn, -1);
      if (one === part) {
        lit?.(drawn.shapes);
      }
      parts.push({ part: one, first: composer.places.count });
      return drawn;
    },
    rowsOf: rowsAt,
    scrolledTo: () => scrolled,
  });
  const clip = { left: 0, top: 0, right: PHONE.wide, bottom: PHONE.high, round: 0 };
  composer.add(part, { x: 0, y: 0, scale: 1, clip, isMoving: true });
  return { shapes: composer.shapes, places: composer.places, parts };
}

/** Every shape on the screen, with the box that it belongs to. Its place says how far it is moved. */
interface Seen extends Rect {
  readonly key: string;
  readonly isWords: boolean;
  readonly numbers: Numbers;
  readonly ink: number;
  readonly from: number;
}
function look({ shapes, places, parts }: Shot): readonly Seen[] {
  const index = new Index({ shapes, places, parts });
  const count = new Map<string, number>();
  return Array.from({ length: shapes.count }, (_, shape) => shape)
    .filter((shape) => !isBeside(kindOf(shapes, shape)))
    .map((shape) => {
      const at = shape * SHAPE;
      const [place = 0, , ink = 0] = shapes.words.subarray(at + 5, at + 8);
      const { part } = index.homeOf(place & 0xffff);
      const own = index.ownOf(shape);
      const isWords = own.words.includes(shape);
      const nth = parts.findIndex((one) => one.part === part);
      const name = `${nth} ${numberOf(shapes, shape)} ${isWords}`;
      const k = count.get(name) ?? 0;
      count.set(name, k + 1);
      const [x = 0, y = 0] = places.data.subarray((place & 0xffff) * PLACE);
      const rect = index.rectOf(shape);
      return {
        ...{ ...rect, x: rect.x + x, y: rect.y + y, key: `${name} ${k}`, isWords },
        ...{ numbers: isWords ? [] : read(shapes, shape), ink, from: shapes.words[at + 4] ?? 0 },
      };
    });
}
const newPage = (): Fixture => {
  const chats = { items: [1, 2, 3], row: (id: number) => ({ Name: `Chat ${id}`, About: "Hi" }) };
  const values = { New: () => undefined, Chat: { ...chats, shared: undefined } };
  return layPage(Page, "Home", PHONE, { skin: PAPER_SKIN, values });
};
const SIZES = ["x", "y", "wide", "high"] as const;
/** Without its place among the shapes of that box. */
const boxOf = (key: string): string => key.replace(/ \d+$/, "");
const TIMES = Array.from({ length: 60 }, (_, k) => (k * WAY) / 60);

it("starts as what one saw, and ends as what one is going to see", () => {
  const page = newPage();
  const from = shoot(page, PAPER_SKIN);
  const way = new Way(from);
  const before = look(from);
  const to = shoot(page, GLASS);
  const start = look(way.on(to, 5000) as Shot);
  const shapeOf = ({ key, numbers, isWords, ...one }: Seen): readonly unknown[] => [
    boxOf(key),
    ...SIZES.map((size) => one[size]),
    // What it's made of, too: its fill and its edge.
    ...(isWords ? [one.from, one.ink] : [numbers[0], numbers[3]]),
  ];
  expect(start.map(shapeOf)).toEqual(expect.arrayContaining(before.map(shapeOf)));
  const end = look(way.on(to, 5000 + WAY * 0.9999) as Shot);
  for (const goal of look(to)) {
    const own = end.filter(({ key }) => boxOf(key) === boxOf(goal.key));
    const isThere = own.some((one) =>
      SIZES.every((size) => Math.abs(one[size] - goal[size]) < 0.05),
    );
    expect(isThere, goal.key).toBe(true);
  }
  expect(way.on(to, 5000 + WAY)).toBeUndefined();
});

it("lets places glide as well, also how much one sees of them", () => {
  const page = newPage();
  const way = new Way(shoot(page, PAPER_SKIN));
  const to = shoot(page, GLASS);
  to.places.data[PLACE - 4] = 0.5;
  const muchAt = (time: number): number =>
    (way.on(to, time) as Shot).places.data[PLACE - 4] ?? Number.NaN;
  expect([0, WAY / 2].map(muchAt)).toEqual([1, 0.75]);
});

it("never lets anything jump", () => {
  const page = newPage();
  const way = new Way(shoot(page, PAPER_SKIN));
  const to = shoot(page, GLASS);
  const frames = TIMES.map((time) => look(way.on(to, time) as Shot));
  for (const [k, frame] of frames.entries()) {
    for (const one of frame.filter(({ isWords }) => !isWords)) {
      const before = frames[k - 1]?.find(({ key }) => key === one.key);
      const [first, last] = [frames[0], frames.at(-1)].map((all) =>
        all?.find(({ key }) => key === one.key),
      );
      for (const size of before && first && last ? SIZES : []) {
        const [step, whole] = [
          one[size] - (before?.[size] ?? 0),
          (last?.[size] ?? 0) - (first?.[size] ?? 0),
        ];
        // Slow at both ends and quick in the middle, but never quicker than half as much again.
        expect(Math.abs(step), `${one.key} ${size}`).toBeLessThan(
          Math.abs(whole) * (1.6 / 60) + 0.01,
        );
      }
    }
  }
});

it("never lets words be gone, and changes them over once", () => {
  const page = newPage();
  const way = new Way(shoot(page, PAPER_SKIN));
  const to = shoot(page, GLASS);
  const both = look(to).filter(({ isWords }) => isWords);
  expect(both.length).toBe(8);
  let turns = 0;
  let last = new Map<string, number>();
  for (const time of TIMES) {
    const lines = look(way.on(to, time) as Shot).filter(({ isWords }) => isWords);
    const now = new Map(lines.map(({ key, from }) => [key, from]));
    for (const { key } of both) {
      const line = lines.find((one) => one.key === key);
      expect((line?.ink ?? 0) & 255, `${key} at ${time}`).toBe(255);
      turns += last.has(key) && last.get(key) !== now.get(key) ? 1 : 0;
    }
    last = now;
  }
  expect(turns).toBe(both.length);
});

it("is done with what only one of them has before the middle, or begins with it after that", () => {
  const page = newPage();
  const way = new Way(shoot(page, PAPER_SKIN));
  const to = shoot(page, GLASS);
  way.on(to, 0);
  const at = (part: number, name: string, kind: string): Seen | undefined => {
    const all = look(way.on(to, WAY * part) as Shot);
    return all.find(({ key }) => key === `0 ${page.find(name).at} ${kind}`);
  };
  const seen = (color = 0): boolean => (color & 255) > 0;
  const PARTS = [0.1, 0.3, 0.5, 0.7];
  // Only the bones have a fill for the row at the top, and write its name. That is a second box, and words.
  const fills = PARTS.map((part) => seen(at(part, "Head", "false 0")?.numbers[0]));
  expect(fills).toEqual([true, true, false, false]);
  const labels = PARTS.map((part) => seen(at(part, "Head", "false 1")?.numbers[0]));
  expect(labels).toEqual([true, true, false, false]);
  expect(PARTS.map((part) => seen(at(part, "Head", "true 0")?.ink))).toEqual([
    ...[true, true, false, false],
  ]);
  // Only the glass has light around its button.
  const lights = PARTS.map((part) => seen(at(part, "New", "false 0")?.numbers[7]));
  expect(lights).toEqual([false, false, false, true]);
});

it("can turn around on its way, from exactly where it is", () => {
  const page = newPage();
  const way = new Way(shoot(page, PAPER_SKIN));
  const to = shoot(page, GLASS);
  way.on(to, 0);
  const middle = way.on(to, WAY * 0.4) as Shot;
  const seen = look(middle);
  const back = new Way(middle);
  const home = shoot(page, PAPER_SKIN);
  const start = look(back.on(home, 1000) as Shot);
  for (const one of seen.filter(({ key }) => key.endsWith(" 0"))) {
    const now = start.find(({ key }) => key === one.key);
    for (const size of SIZES) {
      expect(now?.[size], `${one.key} ${size}`).toBeCloseTo(one[size], 3);
    }
  }
  expect(back.on(home, 1000 + WAY)).toBeUndefined();
});

const INK = 0x4080c0ff;
/** All pieces of light in a picture: what they are, where they begin, and their first color. */
const lightsOf = ({
  shapes,
}: Shot): readonly { kind: number; x: number; y: number; ink: number }[] =>
  Array.from({ length: shapes.count }, (_, k) => k)
    .filter(
      (k) =>
        kindOf(shapes, k) >= BEAM ||
        (k > 0 && kindOf(shapes, k) === MORE && kindOf(shapes, k - 1) === LINK),
    )
    .map((k) => {
      const [x = 0, y = 0] = shapes.floats.subarray(k * SHAPE);
      return { kind: kindOf(shapes, k), x, y, ink: shapes.words[k * SHAPE + 7] ?? 0 };
    });
const lineIn =
  (page: Fixture, points: readonly Point[], ink: number): Lit =>
  (shapes) => {
    const own = new Lights();
    own.tag = page.find("Head").at;
    own.line(points, { ink, thick: 2 });
    shapes.copy(own, 0, own.count, 0);
  };

it("lets each piece of a line glide when both pictures have it", () => {
  const page = newPage();
  const [old, now]: Point[][] = [
    [
      [0, 0],
      [10, 40],
      [20, 0],
    ],
    [
      [100, 0],
      [140, 20],
      [180, 0],
    ],
  ];
  const way = new Way(shoot(page, PAPER_SKIN, lineIn(page, old ?? [], INK)));
  const to = shoot(page, GLASS, lineIn(page, now ?? [], 0xc08040ff));
  way.on(to, 0);
  const middle = lightsOf(way.on(to, WAY / 2) as Shot);
  expect(middle.map(({ kind }) => kind)).toEqual([LINK, LINK, MORE]);
  // The first numbers of a piece say where the one before it begins, and the first piece has none before it.
  expect(middle.map(({ x, y }) => [x, y])).toEqual([
    [50, 0],
    [50, 0],
    [75, 30],
  ]);
  expect(middle.map(({ ink }) => ink)).toEqual([0x808080ff, 0x808080ff, 0x808080ff]);
});

it("lets a line get round, or flat again, while it glides", () => {
  const page = newPage();
  const bodyIn =
    (thick: number, deep: number): Lit =>
    (shapes) => {
      const own = new Lights();
      own.tag = page.find("Head").at;
      own.beam([0, 0], [40, 0], { ink: INK, thick, deep });
      shapes.copy(own, 0, own.count, 0);
    };
  for (const [from, to] of [
    [bodyIn(8, 0), bodyIn(16, 1)],
    [bodyIn(16, 1), bodyIn(8, 0)],
  ] as const) {
    const way = new Way(shoot(page, PAPER_SKIN, from));
    const goal = shoot(page, GLASS, to);
    way.on(goal, 0);
    const { shapes } = way.on(goal, WAY / 2) as Shot;
    const own = Array.from({ length: shapes.count }, (_, k) => k).find(
      (k) => kindOf(shapes, k) === BEAM,
    );
    const sizes = shapes.words[(own ?? 0) * SHAPE + 6] ?? 0;
    // Half of the way, it's as thick as in the middle of both, and half as round.
    expect([(sizes & 0xffff) / 16, Math.round((sizes >>> 16) / 2.55)]).toEqual([12, 50]);
  }
});

it("is done with the light that only one picture has before that of the other comes", () => {
  const page = newPage();
  const [few, many] = [2, 5].map((count) =>
    Array.from({ length: count }, (_, k): Point => [k * 10, 5]),
  );
  const way = new Way(shoot(page, PAPER_SKIN, lineIn(page, few ?? [], INK)));
  const to = shoot(page, GLASS, lineIn(page, many ?? [], INK));
  way.on(to, 0);
  const seenAt = (part: number): readonly number[] =>
    lightsOf(way.on(to, WAY * part) as Shot).map(({ ink }) => ink & 255);
  const [early, late] = [seenAt(0.2), seenAt(0.8)];
  expect([early.length, late.length]).toEqual([2, 5]);
  expect(Math.min(...early, ...late)).toBeGreaterThan(100);
  expect(seenAt(0.5)).toEqual([]);
  // One that comes or goes is with its box, wherever that is on its way.
  const bare = new Way(shoot(page, PAPER_SKIN));
  bare.on(to, 0);
  expect(lightsOf(bare.on(to, WAY * 0.2) as Shot)).toEqual([]);
  expect(lightsOf(bare.on(to, WAY * 0.9) as Shot)).toHaveLength(5);
});

it("lets what code draws go along with its box, and never twice as far", () => {
  const page = newPage();
  const logo = page.find("Logo").at;
  const draw = (count: number): Lights => {
    const own = new Lights();
    own.tag = logo;
    own.box({ x: 2, y: 3, wide: 4, high: 5 }, { fill: INK });
    for (let k = 0; k < count; k++) {
      own.beam([6, 6 + k], [9, 9], { ink: INK });
    }
    return own;
  };
  const from = shoot(page, PAPER_SKIN, undefined, draw(1));
  const start = page.place("Logo");
  const to = shoot(page, GLASS, undefined, draw(2));
  const goal = page.place("Logo");
  expect(start.slice(0, 2)).not.toEqual(goal.slice(0, 2));
  const way = new Way(from);
  way.on(to, 0);
  /** The page has the first place, what scrolls in it the next one, and then comes what code draws. */
  const SKETCHED = 2;
  /** Where each of its shapes is on the page, by the place that it has. */
  const seenAt = (part: number): readonly (readonly number[])[] => {
    const { shapes, places } = way.on(to, WAY * part) as Shot;
    return Array.from({ length: shapes.count }, (_, k) => k)
      .filter((k) => ((shapes.words[k * SHAPE + 5] ?? 0) & 0xffff) === SKETCHED)
      .filter((k) => !isBeside(kindOf(shapes, k)))
      .map((k) => {
        const place = ((shapes.words[k * SHAPE + 5] ?? 0) & 0xffff) * PLACE;
        const [x = 0, y = 0] = shapes.floats.subarray(k * SHAPE);
        return [x + (places.data[place] ?? 0), y + (places.data[place + 1] ?? 0)];
      });
  };
  const [x = 0, y = 0] = start.map((one, k) => (one + (goal[k] ?? 0)) / 2);
  // Halfway, both of its lines are gone, and only the box is there.
  const middle = seenAt(0.5);
  expect(middle).toHaveLength(1);
  expect(middle[0]?.[0]).toBeCloseTo(x + 2, 3);
  expect(middle[0]?.[1]).toBeCloseTo(y + 3, 3);
  expect([seenAt(0.1), seenAt(0.9)].map((all) => all.length)).toEqual([2, 3]);
  // When the other picture has nothing there, it goes as well, and doesn't vanish at once.
  const off = new Way(shoot(page, PAPER_SKIN, undefined, draw(3)));
  const empty = shoot(page, GLASS, undefined, new Lights());
  off.on(empty, 0);
  const leaves = [0.1, 0.3, 0.6].map((part) => lightsOf(off.on(empty, WAY * part) as Shot).length);
  expect(leaves).toEqual([3, 3, 0]);
});

// --- as a wave

/** Somebody has pressed in the corner where a page begins. The one across from there is the last to change. */
const PRESSED: Wave = [0, 0, Math.hypot(PHONE.wide, PHONE.high)];
const WHOLE = EACH + LAG;
const MOMENTS = Array.from({ length: 88 }, (_, k) => k * 10);
/** How far a box is on its way from the one picture to the other. */
const partOf = (all: readonly Seen[], key: string, [start, goal]: readonly Shot[]): number => {
  const [now = 0, before = 0, after = 0] = [all, ...[start, goal].map((one) => one && look(one))]
    .map((one) => one?.find((each) => each.key === key))
    .map((one) => one && one.wide + one.high);
  return (now - before) / (after - before);
};

it("runs over the page as a wave, from where somebody has pressed", () => {
  const page = newPage();
  const both = [shoot(page, PAPER_SKIN), shoot(page, GLASS)] as const;
  const way = new Way(both[0], PRESSED);
  /** The logo stands right where somebody has pressed. The last chat is a good half of the way down from there. */
  const [near, far] = [`0 ${page.find("Logo").at} false 0`, "3 0 false 0"];
  const partsAt = (time: number): readonly number[] => {
    const now = look(way.on(both[1], time) as Shot);
    return [near, far].map((key) => partOf(now, key, both));
  };
  way.on(both[1], 0);
  const [[logo = 0, chat = 0], [last = 0, late = 0]] = [partsAt(120), partsAt(EACH + 40)];
  expect(logo).toBeGreaterThan(0.05);
  expect(chat).toBeCloseTo(0, 6);
  expect(last).toBeCloseTo(1, 4);
  expect(late).toBeGreaterThan(0.5);
  expect(late).toBeLessThan(0.98);
  expect(way.on(both[1], WHOLE - 1)).toBeDefined();
  expect(way.on(both[1], WHOLE)).toBeUndefined();
});

it("changes words over in a wave when what they lie on is halfway", () => {
  const page = newPage();
  const both = [shoot(page, PAPER_SKIN), shoot(page, GLASS)] as const;
  const way = new Way(both[0], PRESSED);
  const olds = new Map(look(both[0]).map(({ key, from }) => [key, from]));
  const turned = new Map<string, number>();
  for (const time of MOMENTS) {
    const now = look(way.on(both[1], time) as Shot);
    for (const chat of [1, 2, 3]) {
      const lines = now.filter(({ key, isWords }) => isWords && key.startsWith(`${chat} `));
      expect(lines.filter(({ ink }) => (ink & 255) === 255)).toHaveLength(2);
      const isNew = partOf(now, `${chat} 0 false 0`, both) >= 0.5;
      for (const { key, from } of lines) {
        expect(from !== olds.get(key), `${key} at ${time}`).toBe(isNew);
      }
      if (isNew && !turned.has(`${chat}`)) {
        turned.set(`${chat}`, time);
      }
    }
  }
  // One chat after the other, from the top to the bottom.
  const [one = 0, two = 0, three = 0] = turned.values();
  expect(one).toBeLessThan(two);
  expect(two).toBeLessThan(three);
});

/** What a page lies on: the kind of each shape of it, and how far the wave has come, where that is one. */
const groundsOf = ({ shapes }: Shot): readonly (readonly [kind: number, wide: number])[] =>
  Array.from({ length: shapes.count }, (_, k) => k)
    .filter((k) => [GROUND, WET].includes(kindOf(shapes, k)))
    .map((k) => [kindOf(shapes, k), shapes.floats[k * SHAPE + 2] ?? 0]);

it("lets the new ground of a page come as a circle over the old one", () => {
  const page = newPage();
  const way = new Way(shoot(page, GLASS), PRESSED);
  const to = shoot(page, PAPER_SKIN);
  const [first, middle, last] = [0, WHOLE / 2, WHOLE - 0.01].map((time) =>
    groundsOf(way.on(to, time) as Shot),
  );
  expect(first).toEqual([
    [GROUND, PHONE.wide],
    [WET, 0],
  ]);
  const [, [, half = 0] = []] = middle ?? [];
  const [, [, whole = 0] = []] = last ?? [];
  expect(whole).toBeCloseTo(half * 2, 0);
  // It ends softly over a part of its way, and by the end that is beyond the last corner.
  expect(whole - (PRESSED[2] * EACH) / LAG).toBeCloseTo(PRESSED[2], 0);
  // A look that comes before that leaves the circle where it is, and has one of its own.
  const next = new Way(way.on(to, 300) as Shot, [PHONE.wide, 0, PRESSED[2]]);
  const kinds = groundsOf(next.on(shoot(page, GLASS), 0) as Shot).map(([kind]) => kind);
  expect(kinds).toEqual([GROUND, WET, WET]);
});

it("goes on from what one sees when another look comes as a wave before the first has arrived", () => {
  const page = newPage();
  const way = new Way(shoot(page, PAPER_SKIN), PRESSED);
  const to = shoot(page, GLASS);
  way.on(to, 0);
  const middle = way.on(to, 300) as Shot;
  const seen = look(middle);
  const back = new Way(middle, [PHONE.wide, PHONE.high, PRESSED[2]]);
  const start = look(back.on(shoot(page, PAPER_SKIN), 1000) as Shot);
  for (const one of seen.filter(({ key }) => key.endsWith(" 0"))) {
    const now = start.find(({ key }) => key === one.key);
    for (const size of SIZES) {
      expect(now?.[size], `${one.key} ${size}`).toBeCloseTo(one[size], 3);
    }
    expect(now?.from, one.key).toBe(one.from);
  }
});

it("scrolls at once while a wave is on its way, also where that hasn't come yet", () => {
  const page = newPage();
  const way = new Way(shoot(page, PAPER_SKIN), PRESSED);
  way.on(shoot(page, GLASS), 0);
  for (const time of [60, 300, 600]) {
    const [rests, scrolls] = [0, 50].map((by) => {
      const to = shoot(page, GLASS, undefined, undefined, by);
      return look(way.on(to, time) as Shot);
    });
    for (const { key, y } of rests ?? []) {
      const [by, now] = [key.startsWith("0 ") ? 0 : 50, scrolls?.find((one) => one.key === key)];
      // It's a bit nearer to where somebody has pressed then, so it's its turn a bit sooner.
      expect(Math.abs(y - by - (now?.y ?? 0)), `${key} at ${time}`).toBeLessThan(2);
    }
  }
});

it("never lets light that only one of two looks has be gone in a wave", () => {
  const page = newPage();
  const [few, many] = [2, 5].map((count) =>
    Array.from({ length: count }, (_, k): Point => [k * 10, 5]),
  );
  const way = new Way(shoot(page, PAPER_SKIN, lineIn(page, few ?? [], INK)), PRESSED);
  const to = shoot(page, GLASS, lineIn(page, many ?? [], INK));
  const counts = MOMENTS.map((time) => {
    const all = lightsOf(way.on(to, time) as Shot);
    expect(all.every(({ ink }) => ink === INK)).toBe(true);
    return all.length;
  });
  expect(new Set(counts)).toEqual(new Set([2, 5]));
  expect(counts).toEqual([...counts].sort((one, other) => one - other));
});
