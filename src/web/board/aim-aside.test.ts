// A press from the side has to hit what one sees there. So this asks the picture: it lays out the corners of all that is drawn
// in the window, as the painter does, and the last one that it draws there is the one.
import { expect, it } from "vitest";
import { MEANS, widths } from "#board/fixture";
import { labelOf, type Lettering, linesOn, signOf, statesOf } from "#board/labels";
import { cellAt, isOnlyWords, pathOf } from "#board/lay";
import { center, common, end, holds, type Point, type Rect, spanOf } from "#board/rect";
import { Dice } from "#board/robot";
import { wordsCalled } from "#board/several";
import { heightsOn, slabOf } from "#board/stands-out";
import { type Camera, cameraOn, paneFrom, type Turn, turned, TURNS, within } from "#board/turn";
import { onBoard, onPane, rectOnPane } from "#board/view";
import { STEP } from "#engine/heights";
import type { Cell } from "#engine/page";
import { FINGER, MOUSE } from "#web/board/aim";
import { type Meant, meantAside } from "#web/board/aim-aside";
import { drawnAt } from "#web/board/aim-slabs";
import { wordsSeen } from "#web/board/arrow-words";
import { leadsSeen } from "#web/board/arrows";
import { find } from "#web/board/find";
import { surfaceWith } from "#web/board/fixture";
import { floorOf } from "#web/board/floors";
import { Library } from "#web/board/library";
import { type High, rectSeen } from "#web/board/lifted";
import { look } from "#web/board/look";
import { nearestOn } from "#web/board/nearest";
import { measureOf } from "#web/board/paint";
import type { Desk } from "#web/board/press";
import { rectOn, seenRect, type Sheet } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";
import { type Stand, standsFor } from "#web/board/tilts";
import { titlesOn } from "#web/board/titles";
import { highOn, nowOf, rectAt, tiltOf, turnedOn } from "#web/board/turned";

const TEXT = `Chats: screen, 390 x 844
  Head: 64 high, row
    Name: 200 x 40
    New: button "New chat"
  Chat: 90 high, row, in front of Head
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
Harbour: 700 x 420, 120 behind Chats
  Quay: 120 high, row
    Here: button "You are here"
  Buoy: 200 x 150, turned 40 right
    Ring: button "Ring"
Postcard: 260 x 150, in front of Settings
  Stamp: 90 high, row
    Fine: button "Fine"
Billboard: 300 x 420, turned 35 left
  Ad: 160 high, row
    Buy: button "Buy it"
    Small print: 60 x 60, turned 30 left

Chats.Head.New -> Settings: opens
Settings.Head.Save -> Chats: goes back
Chats.Chat.Open -> Chats.List: shows
Postcard.Stamp.Fine -> Harbour: leads there
`;
/** The harbour lies below the board, with something on it that is turned. The postcard floats above all others. */
const PLACES = {
  Chats: [0, 0],
  Settings: [430, 0],
  Harbour: [860, 520],
  Postcard: [840, 200],
  Billboard: [-340, 60],
} as const;
const NOTES = [
  { id: "1", says: "1 Talking", at: [0, -120] },
  { id: "2", says: "2 Below them", at: [430, 900] },
  { id: "3", says: "3 At sea", at: [900, 640] },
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
const spans = new WeakMap<readonly Point[], Rect>();
/** The part of the window that a shape takes up. Each is asked for hundreds of points. */
function spanAround(points: readonly Point[]): Rect {
  const span = spans.get(points) ?? spanOf(points.map(([x, y]) => ({ x, y, wide: 0, high: 0 })));
  spans.set(points, span);
  return span;
}
/** Whether a point is in the shape around these, which has no dents. */
function isAround(points: readonly Point[], at: Point): boolean {
  if (!holds(spanAround(points), at, 1e-6)) {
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
/** Something that is drawn, by the name of what a press on it means. All that comes later lies over it. */
interface Drawn {
  readonly name: string;
  readonly corners: readonly Point[];
  readonly when: number;
  /** A hand needn't hit it exactly. */
  readonly isSmall: boolean;
}
/** Where the corners of something at this height are in the window. */
function cornersIn(
  { angle, view, pane }: Surface,
  { x, y, wide, high }: Rect,
  height: High,
): readonly Point[] {
  const { camera, height: up } = angle.through(pane, view, height);
  return [
    [x, y],
    [x + wide, y],
    [x + wide, y + high],
    [x, y + high],
  ].map(([left = 0, top = 0]) => {
    const flat = onPane(view, pane, [left, top]);
    return camera ? turned(camera, pane, flat, up * camera.rise) : flat;
  });
}
const moved = (rect: Rect, [x, y]: Point): Rect => ({ ...rect, x: rect.x + x, y: rect.y + y });
/**
 * When something is drawn that has this number among all that lies flat. On a box that stands turned, all of it comes when that
 * one is drawn, and among each other by how high it is on that. From behind, there is nothing but that box itself.
 */
function timesOn(surface: Surface, sheet: Sheet): (at: number, own: number) => number {
  const { on = [] } = heightsOn(sheet.laid);
  const times = new Map([[0, (own: number) => own]]);
  const backs = new Map<number, number>();
  const add = (all: readonly Stand[], outer: (own: number) => number): void => {
    for (const { sheet: other, own, key, camera, inside } of all) {
      if (other === sheet) {
        if (camera.isBack) {
          backs.set(own.tag, own.at);
        }
        const time = (local: number): number => outer(key) + local / 1e5;
        times.set(own.tag, time);
        add(inside, time);
      }
    }
  };
  add(standsFor(surface), (own) => own);
  return (at, own) => {
    const tag = on[at] ?? 0;
    return (backs.get(tag) ?? at) === at ? (times.get(tag)?.(own) ?? Number.NaN) : Number.NaN;
  };
}
/** The boxes of a page that one sees, and from where to where each goes. The page can float itself, or lie below the board. */
function boxesOn(surface: Surface, sheet: Sheet) {
  const { sheets, camera, view } = surface;
  const { laid, at: corner } = sheet;
  const { foot, thick, tilted = [], on = [] } = heightsOn(laid);
  const timeOf = timesOn(surface, sheet);
  // Whatever has gone past the eye isn't there.
  const most = camera ? camera.most / camera.rise / view.zoom : Infinity;
  return laid.page.cells
    .filter(({ at, isBare }) => !isBare && laid.part.isThere[at])
    .map((cell) => {
      const { at } = cell;
      const [from, to] = [foot[at] ?? 0, (foot[at] ?? 0) + (thick[at] ?? 0)].map((height) =>
        highOn(sheets.all, sheet, at, height, [laid.part, corner]),
      ) as [High, High];
      const tag = on[at] ?? 0;
      const base = tag > 0 ? -(foot[tilted[tag - 1]?.at ?? 0] ?? 0) : floorOf(sheets.all, sheet);
      return {
        ...{ cell, name: pathOf(laid.page, at), from, to, rect: moved(slabOf(laid, at), corner) },
        sides: timeOf(at, (base + (foot[at] ?? 0)) * 2 + 1),
        face: timeOf(at, (base + (foot[at] ?? 0) + (thick[at] ?? 0)) * 2),
        edge: timeOf(at, (base + (foot[at] ?? 0) + (thick[at] ?? 0)) * 2 + 0.5),
      };
    })
    .filter(({ to, face }) => !Number.isNaN(face) && (typeof to !== "number" || to <= most));
}
/** The slabs of all pages: a face, and around it the sides down to where it stands. */
const slabsFrom = (surface: Surface): readonly Drawn[] =>
  surface.sheets.all.flatMap((sheet) =>
    boxesOn(surface, sheet).flatMap(({ cell, name, from, to, rect, sides, face: whole }) => {
      const face = cornersIn(surface, rect, to);
      const body = [...face, ...cornersIn(surface, rect, from)];
      const isSmall = isOnlyWords(cell);
      return [
        { name, corners: body, when: sides, isSmall },
        { name, corners: face, when: whole, isSmall },
      ];
    }),
  );
/** What stands on the edges of boxes: their names, and the words for their states. */
const edgesFrom = (surface: Surface): readonly Drawn[] =>
  surface.sheets.all.flatMap((sheet) => {
    const { laid, at: corner } = sheet;
    const lettering = letteringFor(surface);
    return boxesOn(surface, sheet).flatMap(({ cell, name: path, to, edge }) => {
      const name = labelOf(laid.part, cell, lettering);
      const all = [
        ...(name ? [{ name: path, rect: name.rect, isSmall: false }] : []),
        ...statesOf(laid.part, cell, lettering).map(({ words, rect }) => {
          return { name: `${path}: ${words}`, rect, isSmall: true };
        }),
      ];
      return all.map(({ rect, ...one }) => {
        const corners = cornersIn(surface, moved(rect, corner), to);
        return { ...one, corners, when: edge };
      });
    });
  });
/** The words that lie on the board, below everything else: names of pages with what stands beside them, and sentences. */
function wordsOnBoard(surface: Surface): readonly { readonly name: string; readonly rect: Rect }[] {
  const { view, pane, camera, sentences } = surface;
  // From the side, one sees further than the flat window goes.
  const wide = camera ? paneFrom(camera, pane, 0) : pane;
  const found: { readonly name: string; readonly rect: Rect }[] = [];
  surface.within(wide, () => {
    for (const { path, rect, state } of titlesOn(surface, measureFor(surface).titles).flat()) {
      const [x, y] = onBoard(view, wide, [rect.x, rect.y]);
      const own = { x, y, wide: rect.wide / view.zoom, high: rect.high / view.zoom };
      found.push({ name: state ? `${path}: ${state.turn?.to}` : `name of ${path}`, rect: own });
    }
  });
  const said = sentences.from(view.zoom).map(({ id, rect }) => ({ name: wordsCalled(id), rect }));
  return [...found, ...said];
}
/** When the painter draws the lines of the arrows: right before the faces that are as high. */
const LINE = STEP * 2 - 0.5;
/**
 * When it draws what an arrow says here: last of all. But when a page that floats hides any of it from here, it comes right
 * before the lowest page that floats.
 */
function whenSaid(surface: Surface, words: Rect): number {
  const { all } = surface.sheets;
  const floating = all.filter((sheet) => floorOf(all, sheet) > 0);
  const isHidden = floating.some((sheet) => {
    const floor = floorOf(all, sheet);
    const hides = [floor, floor + heightsOn(sheet.laid).top]
      .flatMap((height) => cornersIn(surface, rectOn(sheet), height))
      .map((at) => surface.pointAt(at, STEP));
    return common(spanAround(hides), words) > 0;
  });
  return isHidden ? Math.min(...floating.map((one) => floorOf(all, one))) * 2 - 0.5 : Infinity;
}
/** What stands between the pages: arrows with what they say, and the words on the board. */
function betweenFrom(surface: Surface): readonly Drawn[] {
  const { view, pane } = surface;
  const isSmall = true;
  const lines = leadsSeen(surface).flatMap(({ name, pieces }) =>
    pieces.map(({ x, y, wide, high }) => {
      const by = 1 / view.zoom;
      const line = { x: x - by, y: y - by, wide: wide + by * 2, high: high + by * 2 };
      const corners = cornersIn(surface, line, STEP);
      return { name, corners, isSmall, when: LINE };
    }),
  );
  const said = [...wordsSeen(surface)].map(([name, { x, y, wide, high }]) => {
    const [left, top] = onBoard(view, pane, [x, y]);
    const rect = { x: left, y: top, wide: wide / view.zoom, high: high / view.zoom };
    const corners = cornersIn(surface, rect, STEP);
    return { name, corners, isSmall, when: whenSaid(surface, rect) };
  });
  const flat = wordsOnBoard(surface).map(({ name, rect }) => ({
    ...{ name, corners: cornersIn(surface, rect, 0), isSmall, when: -1 },
  }));
  return [...lines, ...said, ...flat];
}
/** All that one sees. On a table, that's nothing of what stands on edges. */
const allFrom = (surface: Surface): readonly Drawn[] => [
  ...slabsFrom(surface),
  ...((surface.camera?.labels ?? 1) > 0.5 ? edgesFrom(surface) : []),
  ...betweenFrom(surface),
];
/** When the last of all this is drawn at this point of the window. */
const whenAt = (all: readonly Drawn[], at: Point): number =>
  Math.max(...all.map(({ corners, when }) => (isAround(corners, at) ? when : -Infinity)));
/** What is drawn last there. Two arrows can cross. */
function lastAt(all: readonly Drawn[], at: Point): readonly string[] {
  const last = whenAt(all, at);
  return all
    .filter(({ corners, when }) => when === last && isAround(corners, at))
    .map(({ name }) => name);
}
/** The same names for what a hand means. */
function nameOf({ target, led, noted, state, sign }: Meant): string | undefined {
  const box = target?.isName ? `name of ${target.path}` : target?.path;
  return (
    led ??
    (noted === undefined ? undefined : wordsCalled(noted)) ??
    (state && `${state.path}: ${state.to}`) ??
    sign ??
    box
  );
}
const meantAt = (surface: Surface, at: Point, reach = MOUSE): string | undefined =>
  nameOf(meantAside(surface, at, reach, measureFor(surface)));
/** All pieces of the arrows, as one sees them in the window. */
const linesSeen = (surface: Surface) =>
  leadsSeen(surface).flatMap(({ name, pieces }) =>
    pieces.map(({ x, y, wide, high }) => {
      const [from, to] = [surface.seen([x, y], STEP), surface.seen([x + wide, y + high], STEP)];
      return { name, from, to };
    }),
  );
/** How far the nearest line of this arrow is from here, or of any, in pixels of the window. */
const farFrom = (lines: ReturnType<typeof linesSeen>, at: Point, arrow?: string): number =>
  Math.min(
    ...lines
      .filter(({ name }) => arrow === undefined || name === arrow)
      .map(({ from, to }) => {
        const [across, down] = nearestOn(from, to, at);
        return Math.hypot(at[0] - across, at[1] - down);
      }),
  );

/** So far beside something small a mouse and a finger can still mean it, in pixels of the window. */
const BESIDE = new Map([
  [MOUSE, 16],
  [FINGER, 26],
]);
function isBesideIt({ corners }: Drawn, [x, y]: Point, near: number): boolean {
  const rect = spanAround(corners);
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
  const surface = surfaceWith(TEXT, PLACES, NOTES);
  surface.pick("Settings.Ask");
  surface.pane = { ...surface.pane, wide: 900, high: 800 };
  // All that is in sight stays in sight, so from the side the board is smaller. But the names on edges aren't.
  surface.view = { x: 410, y: 420, zoom };
  surface.turnTo(turn, true);
  return surface;
}

/** Near a corner of one of these, or anywhere in the window. */
function anyHand(dice: Dice, { pane }: Surface, all: readonly Drawn[]): Point {
  if (all.length === 0) {
    return [dice.from(0, pane.wide), dice.from(0, pane.high)];
  }
  const [x, y] = dice.pick(dice.pick(all).corners);
  return [x + dice.from(-30, 30), y + dice.from(-30, 30)];
}
it("means from the side what one sees there, down to the sides of a slab", () => {
  const dice = new Dice(11);
  const [drawn, hits] = [new Set<string>(), new Set<string>()];
  for (let k = 0; k < 10; k++) {
    const surface = boardFrom(FROM[k % FROM.length] as Turn, k < 5 ? 0.75 : 1.6);
    const [all, lines] = [allFrom(surface), linesSeen(surface)];
    const small = all.filter(({ isSmall }) => isSmall);
    const edges = edgesFrom(surface);
    all.forEach(({ name }) => drawn.add(name));
    for (let n = 0; n < 400; n++) {
      const reach = n % 4 < 2 ? MOUSE : FINGER;
      // Most of the board is empty. So every second hand is near something small, or near a name on an edge.
      const at = anyHand(dice, surface, n % 2 === 0 ? [] : n % 4 === 1 ? edges : small);
      const [seen, found] = [lastAt(all, at), meantAt(surface, at, reach)];
      const where = `at ${at.join()} from ${surface.angle.at.join()}, zoom ${surface.view.zoom}`;
      // Whatever a page or a box covers there doesn't count, however near it is.
      const last = whenAt(all, at);
      const near = small.filter(
        (one) => one.when >= last && isBesideIt(one, at, BESIDE.get(reach) ?? 0),
      );
      const beside = near.filter(({ name }) => !name.includes(" -> ")).map(({ name }) => name);
      if (found?.includes(" -> ")) {
        // Nobody means one from beside its line, unless there is nothing but the board or a page. But its words are enough.
        const isFree = seen.every((name) => name in PLACES);
        const isByWords = near.some(
          (one) => one.name === found && one.when > LINE && isBesideIt(one, at, 4),
        );
        const most = isByWords ? Infinity : isFree ? reach.near + 2 : 2;
        expect(farFrom(lines, at, found), `${found} ${where}`).toBeLessThanOrEqual(most);
      } else {
        expect([...(seen.length > 0 ? seen : [undefined]), ...beside], where).toContain(found);
      }
      if (found !== undefined) {
        hits.add(found);
      }
    }
  }
  // All of them have been hit, however small they are: arrows, sentences, names, and the words for both states as well.
  expect([...hits].sort()).toEqual([...drawn].sort());
  expect(hits.size).toBe(42);
});

it("means a line only where one sees it, and not where it goes on below a box", () => {
  let [seen, hidden] = [0, 0];
  for (const turn of FROM) {
    const surface = boardFrom(turn, 0.9);
    const all = allFrom(surface);
    // A hand needn't hit words exactly: those for a state, or what an arrow says.
    const words = all.filter(
      ({ name, when }) => name.includes(": ") || (name.includes(" -> ") && when > LINE),
    );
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

/** Points all along the arrows, so many pixels of the window beside their lines. */
const besideLines = (lines: ReturnType<typeof linesSeen>, by: number): readonly Point[] =>
  lines.flatMap(({ from, to }) => {
    const [across, down] = [to[0] - from[0], to[1] - from[1]];
    const aside = by / Math.hypot(across, down);
    return Array.from(
      { length: 21 },
      (_, k): Point => [
        from[0] + (across * k) / 20 - down * aside,
        from[1] + (down * k) / 20 + across * aside,
      ],
    );
  });
it("means a line from as far beside it as from the front, on the bare board and on a page", () => {
  const count = { board: 0, page: 0 };
  for (const turn of FROM) {
    const surface = boardFrom(turn, 0.9);
    const others = allFrom(surface).filter(({ when }) => when !== LINE);
    const lines = linesSeen(surface);
    for (const reach of [MOUSE, FINGER]) {
      const by = reach.near + 1;
      for (const at of [...besideLines(lines, by), ...besideLines(lines, -by)]) {
        const [below] = lastAt(others, at);
        const isAlone = !others.some(
          (one) => one.isSmall && isBesideIt(one, at, BESIDE.get(reach) ?? 0),
        );
        // A page that floats covers the lines as well, and not only what stands on one.
        const isCovered = others.some(({ corners, when }) => when > LINE && isAround(corners, at));
        if (isAlone && !isCovered && !below?.includes(".")) {
          const { target, led = "none" } = meantAside(surface, at, reach, measureFor(surface));
          const where = `at ${at.join()} from ${turn.join()}`;
          expect(farFrom(lines, at, led), where).toBeLessThan(reach.near + 2);
          // The page is still below the hand, so it goes on showing its arrows.
          expect(target?.path, where).toBe(below);
          count[below ? "page" : "board"]++;
        }
      }
    }
  }
  expect(Math.min(count.board, count.page)).toBeGreaterThan(100);
});

/** Two of these arrows go around the page in the middle, and so past the names of pages. */
const ROW = `One: screen, 390 x 844
  Go: button "Go"
  On: button "On"
Two: screen, 390 x 844, only in open
  On: button "On"
  Off: button "Off", only in closed
Three: screen, 390 x 844
  Back: button "Back"

One.Go -> Three: goes far
One.On -> Two: goes on
Two.On -> Three: goes on
Three.Back -> One: goes back
`;
it("means the words on the board, and not a line that only goes past them", () => {
  const places = { One: [0, 0], Two: [600, 0], Three: [1200, 0] } as const;
  const leads = leadsSeen(surfaceWith(ROW, places));
  const lineFrom = (box: string): Point =>
    leads.find(({ name }) => name.startsWith(box))?.path[0] ?? [0, 0];
  const [first, second] = [lineFrom("One.On"), lineFrom("Two.On")];
  const notes = [
    { id: "right below a line", says: "1 Buy", at: [first[0] + 20, first[1] + 4] },
    { id: "with a line through it", says: "2 Sell", at: [second[0] + 20, second[1] - 12] },
    { id: "far from all lines", says: "3 Pay", at: [1200, -160] },
  ] as const;
  const count = { onLine: 0, onWords: 0, beside: 0 };
  for (const [k, turn] of [...FROM, ...FROM].entries()) {
    const [reach, zoom] = [k < FROM.length ? MOUSE : FINGER, [0.5, 0.75, 1][k % 3] ?? 1];
    const surface = surfaceWith(ROW, places, notes);
    surface.view = { x: 795, y: 300, zoom };
    surface.turnTo(turn, true);
    const [words, slabs, lines] = [wordsOnBoard(surface), slabsFrom(surface), linesSeen(surface)];
    const said = [...wordsSeen(surface).values()];
    // As from the front, a hand can also be a bit beside them, but not below: there, a page begins.
    const by = (reach.near - 0.5) / zoom;
    for (const { name, rect } of words) {
      for (let n = 0; n < 72; n++) {
        const point: Point = [
          rect.x - by + ((rect.wide + by * 2) * (n % 12)) / 11,
          rect.y - by + ((rect.high + by) * Math.floor(n / 12)) / 5,
        ];
        const at = surface.seen(point);
        const isOnArrow = said.some((own) => holds(own, surface.flat(at, STEP), 2));
        if (isOnArrow || lastAt(slabs, at).length > 0) {
          continue;
        }
        const [found, far] = [meantAt(surface, at, reach), farFrom(lines, at)];
        const where = `near ${reach.near} at ${name} from ${turn.join()}, zoom ${zoom}`;
        const isOn = holds(rect, point);
        if (far <= 2) {
          // There, one sees the line and not the words.
          expect(farFrom(lines, at, found), where).toBeLessThanOrEqual(2);
          count.onLine++;
        } else {
          // Between two of them it can be either, but no arrow.
          expect(isOn ? [name] : words.map((one) => one.name), where).toContain(found);
          count[isOn ? "onWords" : "beside"] += Number(far < reach.near + 2);
        }
      }
    }
  }
  // Hands have been right on a line, and so near to one that they'd mean it anywhere else.
  expect(Math.min(...Object.values(count))).toBeGreaterThan(100);
});

/** The sign of a page is at its upper right corner. An arrow from the right ends a bit below that. */
const AGAIN = `Part: 390 x 844
Again: same as Part
Next: screen, 390 x 844
  Back: button "Back"

Next.Back -> Again: goes back
`;
it("means the small sign on the edge of a page, and not the end of an arrow beside it", () => {
  const surface = surfaceWith(AGAIN, { Part: [0, 0], Again: [600, 0], Next: [1200, 0] });
  surface.view = { x: 795, y: 300, zoom: 0.75 };
  surface.turnTo([28, -36], true);
  const { laid, at: corner } = surface.sheetNamed("Again") as Sheet;
  const own = signOf(laid.part, cellAt(laid.page, 0), letteringFor(surface)) as Rect;
  const flat = rectOnPane(surface.view, surface.pane, own, corner);
  const { x, y, wide, high } = rectSeen(surface, flat, heightsOn(laid).thick[0] ?? 0);
  // It's small, so a finger needn't hit it. Here, it would also be near enough to the line.
  const at: Point = [x + wide, y + high + 16];
  expect(farFrom(linesSeen(surface), at)).toBeLessThan(FINGER.near + 2);
  expect(meantAside(surface, at, FINGER, measureFor(surface)).sign).toBe("Again");
  // Its upper half stands out of the page, and a mouse finds that as well.
  const above: Point = [x + wide / 2, y + 1];
  expect(meantAside(surface, above, MOUSE, measureFor(surface)).sign).toBe("Again");
});

/** One arrow goes from page to page, and another one stays on its page, where its words lie over a layer. */
const TIP = `Base: screen, 390 x 600
  Go: button "Go"
  All: rest
    Low: 40 high
  On: button "On"
Next: screen, 390 x 600
Tip: 200 x 200, 1200 in front of Base

Base.Go -> Next: opens the next one
Base.Go -> Base.On: goes further down
`;
/** The same board from there, with the page that floats at this place. */
function tipFrom(turn: Turn, place: Point): Surface {
  const surface = surfaceWith(TIP, { Base: [0, 0], Next: [620, 0], Tip: place });
  surface.view = { x: 500, y: 200, zoom: 0.6 };
  surface.turnTo(turn, true);
  return surface;
}
it("means what an arrow says over all layers, but not where a page floats above that", () => {
  /** Of how many words that page hides all or only some. And on how many points of the others they lie over a layer. */
  const count = { all: 0, some: 0, onLayer: 0 };
  for (const turn of FROM) {
    const away = tipFrom(turn, [0, 5000]);
    const face = floorOf(away.sheets.all, away.sheetNamed("Tip") as Sheet) + 8;
    for (const [name, rect] of wordsSeen(away)) {
      const seen = rectSeen(away, rect, STEP);
      const [x, y] = away.pointAt([center(seen, 0), center(seen, 1)], face);
      // The left edge of the page goes through the middle of these words, or all of them are below it.
      for (const left of [0, 100]) {
        const surface = tipFrom(turn, [x - left, y - 100]);
        const { view, pane } = surface;
        const slabs = slabsFrom(surface);
        const tip = slabs.filter((slab) => slab.name === "Tip");
        const words = wordsSeen(surface).get(name) as Rect;
        const hidden = Array.from({ length: 41 }, (_, k) => {
          const flat: Point = [words.x + (words.wide * k) / 40, center(words, 1)];
          const at = surface.seen(onBoard(view, pane, flat), STEP);
          const isHidden = tip.some(({ corners }) => isAround(corners, at));
          const where = `${k} of ${name} from ${turn.join()}, ${left}`;
          expect(meantAt(surface, at), where).toBe(isHidden ? "Tip" : name);
          count.onLayer += Number(!isHidden && lastAt(slabs, at).includes("Base.All"));
          return isHidden;
        });
        expect(hidden).toContain(true);
        count[hidden.includes(false) ? "some" : "all"]++;
      }
    }
  }
  expect([count.all, count.some]).toEqual([10, 10]);
  expect(count.onLayer).toBeGreaterThan(40);
});

it("means a page that stands turned, and not what an arrow says behind its higher edge", () => {
  const dice = new Dice(29);
  const text = TIP.replace("200 x 200, 1200 in front of Base", "600 x 300, turned 50 left");
  const boardWith = (turn: Turn, place: Point): Surface => {
    const surface = surfaceWith(text, { Base: [0, 0], Next: [620, 0], Tip: place });
    surface.turnTo(turn, true);
    surface.view = { x: 500, y: 200, zoom: 0.5 };
    return surface;
  };
  /** How often that page hides all words of an arrow, only some of them, or none. */
  const count = { all: 0, some: 0, none: 0 };
  for (const turn of FROM) {
    const away = boardWith(turn, [0, 5000]);
    for (const [name, rect] of wordsSeen(away)) {
      const seen = rectSeen(away, rect, STEP);
      for (let k = 0; k < 8; k++) {
        // One sees some point of the page where the words were. As that is higher, it's another point of the board.
        const height = dice.from(100, 460);
        const [x, y] = away.pointAt([center(seen, 0), center(seen, 1)], height);
        const surface = boardWith(turn, [x - 300 - dice.from(0, 200), y - 150]);
        const { view, pane } = surface;
        const tip = slabsFrom(surface).filter((slab) => slab.name === "Tip");
        // Where another page is in front of it, it comes before that, and before all that arrows say.
        const isLate = standsFor(surface).every(({ key }) => key > drawnAt(STEP));
        const words = wordsSeen(surface).get(name);
        const hidden = Array.from({ length: words ? 21 : 0 }, (_, nth) => {
          const flat: Point = [
            (words?.x ?? 0) + ((words?.wide ?? 0) * nth) / 20,
            center(words as Rect, 1),
          ];
          const at = surface.seen(onBoard(view, pane, flat), STEP);
          const isHidden = isLate && tip.some(({ corners }) => isAround(corners, at));
          expect(meantAt(surface, at), `${nth} of ${name}, ${k}`).toBe(isHidden ? "Tip" : name);
          return isHidden;
        });
        count[hidden.includes(true) ? (hidden.includes(false) ? "some" : "all") : "none"]++;
      }
    }
  }
  expect(Math.min(count.all, count.some, count.none)).toBeGreaterThan(5);
});

it("means no faint copy behind a box that stands turned, but whatever one sees there", () => {
  const surface = surfaceWith(`Page: 900 x 300
  Row: row, 200 high
    Card: 160 x 160, many, turned 50 left
      Go: button "Go"
`);
  const [sheet] = surface.sheets.all as [Sheet];
  const all = turnedOn(sheet);
  expect(all.map(({ copy }) => copy?.nth)).toEqual([undefined, 1, 2]);
  for (const turn of FROM) {
    surface.turnTo(turn, true);
    surface.view = { x: 450, y: 150, zoom: 1 };
    const { view, camera } = surface;
    const found = all.map((own) => {
      const { x, y, wide, high } = rectAt(sheet, own.at, nowOf(sheet), own.copy);
      const on = tiltOf(surface.sheets.all, sheet, own);
      // Near its lower edge, nothing else can be in front of it.
      const at = surface.seen([x + wide * 0.1, y + high * 0.9], { on, height: 8 });
      const eye = cameraOn(camera as Camera, view, on);
      return eye.isBack ? "" : meantAt(surface, at);
    });
    expect(found[0], turn.join()).toMatch(/^(Page.Row.Card)?$/);
    expect(found.slice(1).join(), turn.join()).not.toContain("Card");
  }
});

it("means what an arrow says over a layer, also when some page floats lower than that", () => {
  // The words of the arrow lie over the last layer of the first page. Another page floats far away from there.
  const surface = surfaceWith(
    `Base: screen, 390 x 600
  Go: button "Go"
  All: rest
    More: rest
      Most: rest
        Low: 40 high
  On: button "On"
Little: 100 x 100
Low: 100 x 100, in front of Little

Base.Go -> Base.On: goes further down
`,
    { Base: [0, 0], Little: [900, 0], Low: [900, 300] },
  );
  const { all } = surface.sheets;
  const lowest = floorOf(all, all.find(({ name }) => name === "Low") as Sheet);
  for (const turn of FROM) {
    surface.view = { x: 500, y: 200, zoom: 0.6 };
    surface.turnTo(turn, true);
    const { view, pane } = surface;
    const layer = slabsFrom(surface).filter(({ name }) => name === "Base.All.More.Most");
    const [[name, words]] = [...wordsSeen(surface)] as [[string, Rect]];
    const isOver = Array.from({ length: 41 }, (_, k) => {
      const flat: Point = [words.x + (words.wide * k) / 40, center(words, 1)];
      const at = surface.seen(onBoard(view, pane, flat), STEP);
      expect(meantAt(surface, at), `${k} from ${turn.join()}`).toBe(name);
      return layer.some(({ corners, when }) => when > lowest * 2 && isAround(corners, at));
    });
    expect(isOver, turn.join()).toContain(true);
  }
});

it("means whatever is below a page that has gone past the eye", () => {
  // On a table, the eye is right above the second page.
  const surface = surfaceWith(
    "Low: screen, 390 x 844\nHigh: screen, 390 x 844, 2000 in front of Low\n",
    { Low: [0, 0], High: [0, 900] },
  );
  surface.turnTo(TURNS[3] as Turn, true);
  const meant = [0.4, 2.5].map((zoom) => {
    surface.view = { x: 195, y: 422, zoom };
    const { wide, high } = surface.pane;
    const all = Array.from({ length: 200 }, (_, k) =>
      meantAt(surface, [(wide * (k % 20)) / 19, (high * Math.floor(k / 20)) / 9]),
    );
    return [...new Set(all.flatMap((name) => name ?? []))].sort();
  });
  expect(meant).toEqual([["High", "Low"], ["Low"]]);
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
    const slabs = slabsFrom(surface);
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
          expect(lastAt(slabs, seen).at(-1), `on ${path} from ${turn.join()}`).toBe(path);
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
  let [found, highest]: [string | undefined, number] = [undefined, -Infinity];
  const [low, high] = [surface.pointAt(at, 0), surface.pointAt(at, 1)];
  for (const sheet of surface.sheets.all) {
    for (const { name, from, to, rect } of boxesOn(surface, sheet)) {
      // Nothing is turned on these boards.
      let [least, most] = [Number(from), Number(to)];
      for (const [way, start, size] of [
        [0, rect.x, rect.wide],
        [1, rect.y, rect.high],
      ] as const) {
        const by = high[way] - low[way] || 1e-12;
        const [one, two] = [(start - low[way]) / by, (start + size - low[way]) / by];
        [least, most] = [Math.max(least, Math.min(one, two)), Math.min(most, Math.max(one, two))];
      }
      if (least <= most && most >= highest) {
        [found, highest] = [name, most];
      }
    }
  }
  return found;
}

/** Whether a box goes on behind the eye. The graphics card cuts that off, but this test only knows whole boxes. */
function isBehind(surface: Surface): boolean {
  const { sheets, view, pane, camera } = surface;
  return sheets.all.some((sheet) =>
    boxesOn(surface, sheet).some(({ rect: { x, y, wide, high }, to }) =>
      [x, x + wide].some((across) =>
        [y, y + high].some((down) => {
          const [toX, toY] = onPane(view, pane, [across, down]);
          const [right, below] = [toX - pane.wide / 2, toY - pane.high / 2];
          return camera
            ? 1 +
                camera.right[2] * right +
                camera.down[2] * below +
                camera.up[2] * Number(to) * view.zoom * camera.rise <
                0.04
            : false;
        }),
      ),
    ),
  );
}

it("draws last what is nearest to the eye, so nobody needs to know how far away each pixel is", () => {
  const dice = new Dice(12);
  let [count, others] = [0, 0];
  for (let board = 0; board < 10; board++) {
    const surface = surfaceWith(anyPages(dice));
    let [slabs, isOut]: [readonly Drawn[], boolean] = [[], false];
    for (let k = 0; k < 120; k++) {
      if (k % 4 === 0) {
        surface.turnTo(within([dice.from(-60, 60), dice.from(-60, 60)]), true);
        surface.view = { x: dice.from(0, 1300), y: dice.from(0, 1800), zoom: dice.from(0.3, 1.6) };
        [slabs, isOut] = [slabsFrom(surface), isBehind(surface)];
      }
      if (isOut) {
        continue;
      }
      const at: Point = [dice.from(0, surface.pane.wide), dice.from(0, surface.pane.high)];
      const seen = lastAt(slabs, at).at(-1);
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
const [PAGES, BOXES] = [
  ["One", "Two", "Three", "Four"],
  ["A", "B", "C", "D"],
];
/** Four pages beside each other, with rows, buttons and boxes in boxes. Any of them can be in front of another one, or behind it. */
function anyPages(dice: Dice): string {
  const line = (deep: number, name: string, ...words: readonly string[]): string => {
    const said = words.filter(Boolean).join(", ");
    return `${"  ".repeat(deep)}${name}${said && `: ${said}`}\n`;
  };
  const anyDepth = (own: string, all: readonly string[] = []): string => {
    const other = dice.pick(all.filter((name) => name !== own));
    const far = dice.pick(["", "60 ", "300 ", "900 "]);
    return dice.pick(["", "", `${far}in front of ${other}`, `${far}behind ${other}`]);
  };
  const inside = (deep: number, name: string, depth = ""): readonly string[] => {
    const kind = dice.below(deep > 4 ? 2 : 4);
    if (kind === 0) {
      return [line(deep, name, `button "Go ${name}"`, depth)];
    }
    if (kind === 1) {
      return [line(deep, name, `${40 + dice.below(120)} x ${40 + dice.below(60)}`, depth)];
    }
    const all = [0, 1, 2].slice(0, 1 + dice.below(3));
    return [
      line(deep, name, kind === 2 ? "row" : "", depth),
      ...all.flatMap((k) => inside(deep + 1, `${name}${k}`)),
    ];
  };
  return (PAGES ?? [])
    .flatMap((page) => [
      line(0, page, "screen, 390 x 844", anyDepth(page, PAGES)),
      ...(BOXES ?? []).flatMap((name) => inside(1, name, anyDepth(name, BOXES))),
    ])
    .join("");
}
