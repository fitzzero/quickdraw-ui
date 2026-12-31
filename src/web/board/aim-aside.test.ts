// A press from the side has to hit what one sees there. So this asks the picture: it lays out the corners of all that is drawn
// in the window, as the painter does, and the last one that it draws there is the one.
import { expect, it } from "vitest";
import { MEANS, widths } from "#board/fixture";
import { labelOf, type Lettering, linesOn, signOf, statesOf } from "#board/labels";
import { cellAt, isOnlyWords, pathOf } from "#board/lay";
import { common, end, type Point, type Rect, spanOf } from "#board/rect";
import { Dice } from "#board/robot";
import { wordsCalled } from "#board/several";
import { heightsOn, slabOf } from "#board/stands-out";
import { type Turn, turned, TURNS, within } from "#board/turn";
import { onBoard, onPane, rectOnPane } from "#board/view";
import { STEP } from "#engine/heights";
import type { Cell } from "#engine/page";
import { MOUSE } from "#web/board/aim";
import { type Meant, meantAside } from "#web/board/aim-aside";
import { wordsSeen } from "#web/board/arrow-words";
import { leadsSeen } from "#web/board/arrows";
import { find } from "#web/board/find";
import { surfaceWith } from "#web/board/fixture";
import { Library } from "#web/board/library";
import { rectSeen } from "#web/board/lifted";
import { look } from "#web/board/look";
import { measureOf } from "#web/board/paint";
import type { Desk } from "#web/board/press";
import { seenRect, type Sheet } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";
import { titlesOn } from "#web/board/titles";

const TEXT = `Chats: screen, 390 x 844
  Head: 64 high, row
    Name: 200 x 40
    New: button "New chat"
  Chat: 90 high, row
    Face: picture, 40 x 40
    Open: button "Open"
  Says: text "Three are open"
  List: rest
    Inner: 300 x 200, only in filled
      Deep: 100 x 100
    None: text "No chats yet", only in empty
Settings: screen, 390 x 844
  Head: 64 high, row
    Save: button "Save"
  Ask: over Settings, middle, 300 x 200
    Yes: button "Yes"

Chats.Head.New -> Settings: opens
Settings.Head.Save -> Chats: goes back
Chats.Chat.Open -> Chats.List: shows
`;
const NOTES = [
  { id: "1", says: "1 Talking", at: [0, -120] },
  { id: "2", says: "2 Below them", at: [430, 900] },
] as const;
/** How large everything is that one reads there. The names of boxes are as large as they'd be from the front. */
const measureFor = (surface: Surface) =>
  measureOf({ skin: MEANS.skin, wideOf: widths }, surface.view.zoom);
const letteringFor = (surface: Surface): Lettering => ({
  ...measureFor(surface).lettering,
  zoom: surface.view.zoom / surface.angle.share,
});
const isLeft = ([ax, ay]: Point, [bx, by]: Point, [x, y]: Point): number =>
  (bx - ax) * (y - ay) - (by - ay) * (x - ax);
const isBeside = ([x, y]: Point, [atX, atY]: Point): boolean =>
  Math.abs(x - atX) > 1e-6 || Math.abs(y - atY) > 1e-6;
/** Whether a point is in the shape around these, which has no dents. */
function isAround(points: readonly Point[], at: Point): boolean {
  const { x, y, wide, high } = spanOf(points.map(([left, top]) => around(left, top)));
  const nearest: Point = [
    Math.max(x, Math.min(at[0], x + wide)),
    Math.max(y, Math.min(at[1], y + high)),
  ];
  if (isBeside(nearest, at)) {
    // Mostly it's far away.
    return false;
  }
  // It's outside when a line through two of them has all others on one side, and this one on the other.
  return !points.some((one) =>
    points.some((two) => {
      const sides = points.map((point) => isLeft(one, two, point));
      const own = isLeft(one, two, at);
      const isEdge = one !== two && Math.hypot(one[0] - two[0], one[1] - two[1]) > 1e-9;
      return isEdge && sides.every((side) => side <= 1e-6) && own > 1e-6;
    }),
  );
}
const around = (x: number, y: number): Rect => ({ x, y, wide: 0, high: 0 });
/** Something that is drawn, by the name of what a press on it means. All that comes later lies over it. */
interface Drawn {
  readonly name: string;
  readonly corners: readonly Point[];
  readonly when: number;
  /** A hand needn't hit it exactly. */
  readonly isSmall: boolean;
}
/** Where the corners of something at this height are in the window. */
const cornersIn = (
  { camera, view, pane }: Surface,
  { x, y, wide, high }: Rect,
  height: number,
): readonly Point[] =>
  [
    [x, y],
    [x + wide, y],
    [x + wide, y + high],
    [x, y + high],
  ].map(([left = 0, top = 0]) => {
    const flat = onPane(view, pane, [left, top]);
    return camera ? turned(camera, pane, flat, height * view.zoom * camera.rise) : flat;
  });
const moved = (rect: Rect, [x, y]: Point): Rect => ({ ...rect, x: rect.x + x, y: rect.y + y });
/** The slabs of all pages: a face, and around it the sides down to where it stands. */
const slabsFrom = (surface: Surface): readonly Drawn[] =>
  surface.sheets.all.flatMap(({ laid, at: corner }) => {
    const { foot, thick } = heightsOn(laid);
    const { page, part } = laid;
    return page.cells.flatMap(({ at, isBare }) => {
      if (isBare || !part.isThere[at]) {
        return [];
      }
      const [from, rect] = [foot[at] ?? 0, moved(slabOf(laid, at), corner)];
      const to = from + (thick[at] ?? 0);
      const [name, face] = [pathOf(page, at), cornersIn(surface, rect, to)];
      const body = [...face, ...cornersIn(surface, rect, from)];
      const isSmall = isOnlyWords(cellAt(page, at));
      return [
        { name, corners: body, when: from * 2 + 1, isSmall },
        { name, corners: face, when: to * 2, isSmall },
      ];
    });
  });
/** What stands on the edges of boxes: their names, and the words for their states. */
const edgesFrom = (surface: Surface): readonly Drawn[] =>
  surface.sheets.all.flatMap(({ laid, at: corner }) => {
    const { foot, thick } = heightsOn(laid);
    return laid.page.cells.flatMap((cell) => {
      const [path, lettering] = [pathOf(laid.page, cell.at), letteringFor(surface)];
      const height = (foot[cell.at] ?? 0) + (thick[cell.at] ?? 0);
      const name = labelOf(laid.part, cell, lettering);
      const all = [
        ...(name ? [{ name: path, rect: name.rect, isSmall: false }] : []),
        ...statesOf(laid.part, cell, lettering).map(({ words, rect }) => {
          return { name: `${path}: ${words}`, rect, isSmall: true };
        }),
      ];
      return all.map(({ rect, ...one }) => {
        const corners = cornersIn(surface, moved(rect, corner), height);
        return { ...one, corners, when: height * 2 + 0.5 };
      });
    });
  });
/** What stands between the boxes: arrows with their words, and sentences. */
function betweenFrom(surface: Surface): readonly Drawn[] {
  const { view, pane, sentences } = surface;
  const isSmall = true;
  const lines = leadsSeen(surface).flatMap(({ name, pieces }) =>
    pieces.map(({ x, y, wide, high }) => {
      const by = 1 / view.zoom;
      const line = { x: x - by, y: y - by, wide: wide + by * 2, high: high + by * 2 };
      const corners = cornersIn(surface, line, STEP);
      return { name, corners, isSmall, when: STEP * 2 - 0.5 };
    }),
  );
  const said = [...wordsSeen(surface)].map(([name, { x, y, wide, high }]) => {
    const [left, top] = onBoard(view, pane, [x, y]);
    const rect = { x: left, y: top, wide: wide / view.zoom, high: high / view.zoom };
    return { name, corners: cornersIn(surface, rect, STEP), isSmall, when: Infinity };
  });
  const notes = sentences.from(view.zoom).map(({ id, rect }) => ({
    ...{ name: wordsCalled(id), corners: cornersIn(surface, rect, 0), isSmall, when: -1 },
  }));
  return [...lines, ...said, ...notes];
}
/** All that one sees. On a table, that's nothing of what stands on edges. */
const allFrom = (surface: Surface): readonly Drawn[] => [
  ...slabsFrom(surface),
  ...((surface.camera?.labels ?? 1) > 0.5 ? edgesFrom(surface) : []),
  ...betweenFrom(surface),
];
/** What is drawn last at this point of the window. Two arrows can cross. */
function lastAt(all: readonly Drawn[], at: Point): readonly string[] {
  const here = all.filter(({ corners }) => isAround(corners, at));
  const last = Math.max(...here.map(({ when }) => when));
  return here.filter(({ when }) => when === last).map(({ name }) => name);
}
/** What is drawn last of all boxes at this point. */
const seenAt = (surface: Surface, at: Point): string | undefined =>
  lastAt(slabsFrom(surface), at).at(-1);
/** The same names for what a hand means. The names of pages lie on the board, where nothing else is. */
function nameOf({ target, led, noted, state, sign }: Meant): string | undefined {
  const box = target?.isName ? undefined : target?.path;
  return (
    led ??
    (noted === undefined ? undefined : wordsCalled(noted)) ??
    (state && `${state.path}: ${state.to}`) ??
    sign ??
    box
  );
}
const meantAt = (surface: Surface, at: Point): string | undefined =>
  nameOf(meantAside(surface, at, MOUSE, measureFor(surface)));

/** So far beside something small a hand can still mean it, in pixels of the window. */
const BESIDE = 16;
function isBesideIt({ corners }: Drawn, [x, y]: Point, near = BESIDE): boolean {
  const rect = spanOf(corners.map(([left, top]) => around(left, top)));
  const far = Math.hypot(
    Math.max(rect.x - x, 0, x - end(rect, 0)),
    Math.max(rect.y - y, 0, y - end(rect, 1)),
  );
  return far < near;
}
/** From each side, and from two in between, as while somebody turns the board. */
const FROM: readonly Turn[] = [...TURNS.slice(1), [-20, 30], [40, -10]];
/** A board with all of it, seen from there. The dialog is open, because it's selected. */
function boardFrom(turn: Turn, zoom: number): Surface {
  const surface = surfaceWith(TEXT, { Chats: [0, 0], Settings: [430, 0] }, NOTES);
  surface.pick("Settings.Ask");
  surface.pane = { ...surface.pane, wide: 900, high: 800 };
  // All that is in sight stays in sight, so from the side the board is smaller. But the names on edges aren't.
  surface.view = { x: 410, y: 420, zoom };
  surface.turnTo(turn, true);
  return surface;
}

it("means from the side what one sees there, down to the sides of a slab", () => {
  const dice = new Dice(11);
  const [drawn, hits] = [new Set<string>(), new Set<string>()];
  for (let k = 0; k < 10; k++) {
    const surface = boardFrom(FROM[k % FROM.length] as Turn, k < 5 ? 0.75 : 1.6);
    const all = allFrom(surface);
    const small = all.filter(({ isSmall }) => isSmall);
    all.forEach(({ name }) => drawn.add(name));
    for (let n = 0; n < 400; n++) {
      // Most of the board is empty. So every second hand is near something small.
      const [x, y] = n % 2 === 0 ? [undefined, undefined] : dice.pick(dice.pick(small).corners);
      const at: Point = [
        x === undefined ? dice.from(0, surface.pane.wide) : x + dice.from(-30, 30),
        y === undefined ? dice.from(0, surface.pane.high) : y + dice.from(-30, 30),
      ];
      const [seen, found] = [lastAt(all, at), meantAt(surface, at)];
      const beside = small.filter((one) => isBesideIt(one, at)).map(({ name }) => name);
      const where = `at ${at.join()} from ${surface.angle.at.join()}, zoom ${surface.view.zoom}`;
      const can = [...(seen.length > 0 ? seen : [undefined]), ...beside];
      expect(can, where).toContain(found);
      if (found !== undefined) {
        hits.add(found);
      }
    }
  }
  // All of them have been hit, however small they are: arrows, sentences, and the words for both states as well.
  expect([...hits].sort()).toEqual([...drawn].sort());
  expect(hits.size).toBe(23);
});

it("means a line only where one sees it, and not where it goes on below a box", () => {
  let [seen, hidden] = [0, 0];
  for (const turn of FROM) {
    const surface = boardFrom(turn, 0.9);
    const all = allFrom(surface);
    // A hand needn't hit words exactly: those for a state, or what an arrow says.
    const words = all.filter(({ name, when }) => name.includes(": ") || when === Infinity);
    for (const { name, pieces } of leadsSeen(surface)) {
      for (const { x, y, wide, high } of pieces) {
        for (let share = 0; share <= 1; share += 0.05) {
          // Some lines run right along the edge of a box. So it's a bit beside their middle, where that isn't both.
          const [across, down] = surface.seen([x + wide * share, y + high * share], STEP);
          const at: Point = [across + 0.21, down + 0.37];
          const last = lastAt(all, at);
          const beside = words.filter((one) => isBesideIt(one, at, 4)).map((one) => one.name);
          expect([...last, ...beside], `${name} from ${turn.join()}`).toContain(
            meantAt(surface, at),
          );
          [seen, hidden] = last.includes(name) ? [seen + 1, hidden] : [seen, hidden + 1];
        }
      }
    }
  }
  expect(Math.min(seen, hidden)).toBeGreaterThan(40);
});

it("means only boxes and sentences with Shift, and only boxes for whoever says something", () => {
  const surface = boardFrom([28, 36], 0.9);
  const desk = { measure: () => measureFor(surface) } as unknown as Desk;
  const [name = "", words] =
    [...wordsSeen(surface)].find(([one]) => one.includes("Settings")) ?? [];
  const state = surface.sheets.all.flatMap((sheet) => {
    const { page, part } = sheet.laid;
    return page.cells.flatMap((cell) => statesOf(part, cell, letteringFor(surface)));
  })[1];
  const inWindow = (rect: Rect): Rect => rectOnPane(surface.view, surface.pane, rect);
  const { foot, thick } = heightsOn((surface.sheetNamed("Chats") as Sheet).laid);
  const list = surface.sheetNamed("Chats")?.glide.numberOf("Chats.List") ?? -1;
  const [note] = surface.sentences.from(surface.view.zoom);
  const spots = [
    rectSeen(surface, words as Rect, STEP),
    rectSeen(surface, inWindow(state?.rect as Rect), (foot[list] ?? 0) + (thick[list] ?? 0)),
    rectSeen(surface, inWindow(note?.rect as Rect), 0),
  ].map(({ x, y, wide, high }): Point => [x + wide / 2, y + high / 2]);
  /** What a press means there: an arrow, a state or a sentence. */
  const pressed = (isShift = false): readonly unknown[] => {
    const [arrow, onEdge, sentence] = spots.map((at) => find(at, MOUSE, surface, desk, isShift));
    return [arrow?.led, onEdge?.state?.to, sentence?.noted];
  };
  expect(pressed()).toEqual([name, "empty", "1"]);
  expect(pressed(true)).toEqual([undefined, undefined, "1"]);
  const [, onEdge] = spots.map((at) => find(at, MOUSE, surface, desk, true));
  expect(onEdge?.target?.path).toBe("Chats.List");
  surface.tools.chooseBy("c");
  expect(surface.tools.now.does).toBe("say");
  expect(pressed()).toEqual([undefined, undefined, undefined]);
});

const PARTS = `Home: screen, 560 x 640
  Side: same as Side
  Me: button "Me", only in signed in
  You: button "Sign in", only in signed out
  Ask: over Home, middle, 300 x 200
Side: 430 x 400
  Me: button, only in signed in
  In: link "Sign in", only in signed out
`;
/** A page that shows a part, and the part itself with both of its looks. */
function partsFrom(turn: Turn): Surface & { readonly library: Library } {
  const surface = surfaceWith(PARTS, { Home: [0, 0], Side: [660, 0] });
  surface.view = { x: 780, y: 300, zoom: 0.7 };
  surface.turnTo(turn, true);
  const library = new Library(surface);
  while (library.step(Number.POSITIVE_INFINITY)) {
    // One more picture.
  }
  return Object.assign(surface, { library });
}
/** What a press in the middle of this means. It's where it would be from the front, and so high above the board. */
function meantOn(surface: Surface, flat: Rect, height: number): Meant {
  const { x, y, wide, high } = rectSeen(surface, flat, height);
  return meantAside(surface, [x + wide / 2, y + high / 2], MOUSE, measureFor(surface));
}
it("means the page by its name, and what stands beside that: its states and its tabs", () => {
  for (const turn of TURNS.slice(1)) {
    const surface = partsFrom(turn);
    const says: string[] = [];
    for (const { path, words, rect, state } of titlesOn(
      surface,
      measureFor(surface).titles,
    ).flat()) {
      const { target, state: found } = meantOn(surface, rect, 0);
      const sheet = surface.sheetNamed(path.split(".")[0]);
      expect(target, `${words} from ${turn.join()}`).toMatchObject({ sheet, path, isName: true });
      expect([found?.path, found?.to]).toEqual([state && path, state?.turn?.to]);
      says.push(state?.words ?? words);
    }
    const states = ["signed in", "signed out"];
    expect(says).toEqual(["Home", ...states, "Ask", "Side", ...states]);
  }
});

it("means the sign of a part, and each of its looks", () => {
  for (const turn of TURNS.slice(1)) {
    const surface = partsFrom(turn);
    const { view, pane, library } = surface;
    const { laid } = surface.sheetNamed("Home") as Sheet;
    const cell = laid.page.cells.find(({ box }) => box.name === "Side") as Cell;
    const rect = signOf(laid.part, cell, letteringFor(surface)) as Rect;
    const { foot, thick } = heightsOn(laid);
    const height = (foot[cell.at] ?? 0) + (thick[cell.at] ?? 0);
    const { sign } = meantOn(surface, rectOnPane(view, pane, rect), height);
    // It stands on an edge, and on a table one doesn't see that.
    expect(sign, `from ${turn.join()}`).toBe(turn === TURNS[3] ? undefined : "Home.Side");
    // Each look is a slab as well, and a press on it shows that one.
    expect(library.all).toHaveLength(2);
    for (const one of library.all) {
      const flat = rectOnPane(view, pane, one.rect as Rect);
      const { look: found, target } = meantOn(
        surface,
        flat,
        heightsOn(one.laid).top * one.picture.scale,
      );
      expect([found?.look.says, target]).toEqual([one.look.says, undefined]);
    }
  }
});

/** Three pages beside each other. On each of them, words stand right above a list and right below it. */
const LISTS = ["One", "Two", "Three"]
  .map(
    (name) => `${name}: screen, 390 x 844
  Top: row
    Chats: title "Your chats", rest
    New: button "New"
  Open: text "3 are open"
  List: rest
    Chat: 90 high, row
      Face: picture, 40 x 40
      Says: text "See you at six", rest
      Go: button "Go"
    Others: link "All others"
  Next: text "The next one begins in 6:41:12"
  Tabs: row
    Home: button "Home"
    People: button "People"
`,
  )
  .join("");
/**
 * Points all over the letters of a line: from the upper edge of a large one down to where it stands. The first and the
 * last letter have about a pixel of room beside them.
 */
const pointsOn = ({ x, y, wide, high }: Rect, size: number): readonly Point[] =>
  [0, 0.2, 0.4, 0.6, 0.8, 1].flatMap((across) =>
    [-0.36, 0, 0.34].map(
      (down): Point => [x + 1 + (wide - 2) * across, y + high / 2 + size * down],
    ),
  );

it("covers no words with a layer above or below them, from each side", () => {
  const surface = surfaceWith(LISTS, { One: [0, 0], Two: [430, 0], Three: [860, 0] });
  look(surface, "");
  [surface.view, surface.goal] = [surface.goal ?? surface.view, undefined];
  let count = 0;
  for (const turn of TURNS.slice(1)) {
    surface.turnTo(turn, true);
    for (const { laid, at: corner } of surface.sheets.all) {
      const { page, part, means } = laid;
      const { foot, thick } = heightsOn(laid);
      for (const cell of page.cells.filter(({ at }) => part.words[at])) {
        const { at, look: own } = cell;
        const points = linesOn(part, cell, means.ruler.linesOf(part, at)).flatMap((line) =>
          pointsOn(line, own.words.size),
        );
        for (const [x, y] of points) {
          const height = (foot[at] ?? 0) + (thick[at] ?? 0);
          const seen = surface.seen([corner[0] + x, corner[1] + y], height);
          const path = pathOf(page, at);
          expect(seenAt(surface, seen), `on ${path} from ${turn.join()}`).toBe(path);
          count++;
        }
      }
    }
  }
  expect(count).toBeGreaterThan(1000);
});

/**
 * What a line from the eye meets first, by the heights alone. While it goes down, its point of the board moves evenly. So
 * for each slab, that's the highest point where the line is above it.
 */
function nearestAt(surface: Surface, at: Point): string | undefined {
  let [found, highest]: [string | undefined, number] = [undefined, -1];
  const [low, high] = [surface.pointAt(at, 0), surface.pointAt(at, 1)];
  for (const { laid, at: corner } of surface.sheets.all) {
    const { foot, thick } = heightsOn(laid);
    for (const { at: k, isBare } of laid.page.cells) {
      if (isBare || !laid.part.isThere[k]) {
        continue;
      }
      const { x, y, wide, high: tall }: Rect = slabOf(laid, k);
      const from = foot[k] ?? 0;
      let [least, most] = [from, from + (thick[k] ?? 0)];
      for (const [way, start, size] of [
        [0, corner[0] + x, wide],
        [1, corner[1] + y, tall],
      ] as const) {
        const by = high[way] - low[way] || 1e-12;
        const [one, two] = [(start - low[way]) / by, (start + size - low[way]) / by];
        [least, most] = [Math.max(least, Math.min(one, two)), Math.min(most, Math.max(one, two))];
      }
      if (least <= most && most >= highest) {
        [found, highest] = [pathOf(laid.page, cellAt(laid.page, k).at), most];
      }
    }
  }
  return found;
}

/** Whether a box goes on behind the eye. The graphics card cuts that off, but this test only knows whole boxes. */
function isBehind({ sheets, view, pane, camera }: Surface): boolean {
  return sheets.all.some(({ laid, at: [left, top] }) =>
    laid.page.cells.some(({ at }) => {
      const { x, y, wide, high } = slabOf(laid, at);
      return [x, x + wide].some((across) =>
        [y, y + high].some((down) => {
          const [toX, toY] = onPane(view, pane, [left + across, top + down]);
          const [right, below] = [toX - pane.wide / 2, toY - pane.high / 2];
          return camera ? 1 + camera.right[2] * right + camera.down[2] * below < 0.1 : false;
        }),
      );
    }),
  );
}

it("draws last what is nearest to the eye, so nobody needs to know how far away each pixel is", () => {
  const dice = new Dice(12);
  let [count, others] = [0, 0];
  for (let board = 0; board < 10; board++) {
    const surface = surfaceWith(anyPages(dice));
    let isOut = false;
    for (let k = 0; k < 120; k++) {
      if (k % 4 === 0) {
        surface.turnTo(within([dice.from(-60, 60), dice.from(-60, 60)]), true);
        surface.view = { x: dice.from(0, 1300), y: dice.from(0, 1800), zoom: dice.from(0.3, 1.6) };
        isOut = isBehind(surface);
      }
      if (isOut) {
        continue;
      }
      const at: Point = [dice.from(0, surface.pane.wide), dice.from(0, surface.pane.high)];
      const seen = seenAt(surface, at);
      const near = nearestAt(surface, at);
      if (seen !== near) {
        // With too little room, boxes lie in each other, and then nobody can say which of them is nearer.
        const [one, two] = [seen, near].map((path = "") => seenRect(surface, path));
        const where = `at ${at.join()} from ${surface.angle.at.join()}`;
        expect(one && two && common(one, two), `${seen} and ${near} ${where}`).toBeGreaterThan(0);
        others++;
      }
      count += seen ? 1 : 0;
    }
  }
  expect(count).toBeGreaterThan(200);
  expect(others).toBeLessThan(count / 100);
});
/** Four pages beside each other, with rows, buttons and boxes in boxes. */
function anyPages(dice: Dice): string {
  const line = (deep: number, words: string): string => `${"  ".repeat(deep)}${words}`;
  const inside = (deep: number, name: string): readonly string[] => {
    const kind = dice.below(deep > 4 ? 2 : 4);
    if (kind === 0) {
      return [line(deep, `${name}: button "Go ${name}"`)];
    }
    if (kind === 1) {
      return [line(deep, `${name}: ${40 + dice.below(120)} x ${40 + dice.below(60)}`)];
    }
    const all = [0, 1, 2].slice(0, 1 + dice.below(3));
    return [
      line(deep, `${name}${kind === 2 ? ": row" : ""}`),
      ...all.flatMap((k) => inside(deep + 1, `${name}${k}`)),
    ];
  };
  return ["One", "Two", "Three", "Four"]
    .flatMap((page) => [
      `${page}: screen, 390 x 844`,
      ...["A", "B", "C", "D"].flatMap((name) => inside(1, name)),
    ])
    .map((one) => `${one}\n`)
    .join("");
}
