// Boxes that stand turned, on whole boards. A line from the eye says what one sees at a point of the window: whatever it meets
// first. The painter draws each turned box as a whole, so it has to find the right turn for that, and a hand goes by the same.
import { expect, it } from "vitest";
import { widths } from "#board/fixture";
import type { Lettering } from "#board/labels";
import { pathOf } from "#board/lay";
import { common, end, holds, type Point, type Rect, start } from "#board/rect";
import { Dice } from "#board/robot";
import { heightsOn, slabOf } from "#board/stands-out";
import { type Camera, type Tilt, turned, TURNS, within } from "#board/turn";
import { onPane } from "#board/view";
import { MOUSE } from "#web/board/aim";
import { slabAt } from "#web/board/aim-slabs";
import { surfaceWith } from "#web/board/fixture";
import { floorOf } from "#web/board/floors";
import { faceOf } from "#web/board/lifted";
import { seenRect, type Sheet } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";
import { type Stand, standsFor, standsIn } from "#web/board/tilts";

/** Four pages beside each other with boxes in boxes. Half of the pages stand turned, and some of the boxes. */
function anyBoard(dice: Dice, most: number): string {
  const turn = (share: number): string =>
    dice.next() < share ? `turned ${5 + dice.below(most)} ${dice.pick(["left", "right"])}` : "";
  const line = (deep: number, name: string, ...words: readonly string[]): string => {
    const said = words.filter(Boolean).join(", ");
    return `${"  ".repeat(deep)}${name}${said && `: ${said}`}\n`;
  };
  const box = (deep: number, name: string): string => {
    const kind = dice.below(deep > 3 ? 2 : 4);
    if (kind === 0) {
      return line(deep, name, `button "Go ${name}"`, turn(0.15));
    }
    if (kind === 1) {
      return line(deep, name, `${40 + dice.below(60)} x ${40 + dice.below(60)}`, turn(0.3));
    }
    const inside = Array.from({ length: 1 + dice.below(3) }, (_, k) =>
      box(deep + 1, `${name}${k}`),
    );
    return line(deep, name, kind === 2 ? "row" : "", turn(0.15)) + inside.join("");
  };
  return ["One", "Two", "Three", "Four"]
    .map((name, k) => {
      const depth =
        k > 0
          ? dice.pick(["", "", "60 in front of One", "200 in front of One", "100 behind One"])
          : "";
      const inside = ["A", "B"].map((one) => box(1, `${name.charAt(0)}${one}`));
      return line(0, name, "screen, 390 x 844", depth, turn(0.5)) + inside.join("");
    })
    .join("");
}

type Spot = readonly [x: number, y: number, height: number];
/** The same point for whoever stands on this box, or on the board without one. Each outer turn is taken back first. */
function onTilt(at: Spot, tilt: Tilt | undefined, open: number): Spot {
  if (!tilt) {
    return at;
  }
  const [x, y, height] = onTilt(at, tilt.on, open);
  const angle = (tilt.degrees * open * Math.PI) / 180;
  const [sine, cosine] = [Math.sin(angle), Math.cos(angle)];
  const [beside, over] = [x - tilt.middle, height - tilt.foot * open];
  return [tilt.middle + beside * cosine + over * sine, y, over * cosine - beside * sine];
}
/** How far along this line a slab begins, or nothing when the line goes past it. */
function meets(from: Spot, to: Spot, rect: Rect, low: number, high: number): number | undefined {
  let [first, last] = [0, Infinity];
  for (const [way, least, most] of [
    [0, start(rect, 0), end(rect, 0)],
    [1, start(rect, 1), end(rect, 1)],
    [2, low, high],
  ] as const) {
    const long = to[way] - from[way] || 1e-12;
    const [one, two] = [(least - from[way]) / long, (most - from[way]) / long];
    [first, last] = [Math.max(first, Math.min(one, two)), Math.min(last, Math.max(one, two))];
  }
  return first <= last ? first : undefined;
}
/** Something that a line meets, and how far along the line that is. */
type Met = readonly [path: string, far: number];
/** All that such a line meets of what lies flat on this box, or on the board. From behind, that's only the box itself. */
function metOn(
  sheet: Sheet,
  line: readonly [Spot, Spot],
  open: number,
  floor: number,
  stand?: Stand,
): readonly Met[] {
  const { laid, at: corner } = sheet;
  const { foot, thick, on = [] } = heightsOn(laid);
  const [from, to] = line.map((spot) => onTilt(spot, stand?.tilt, open)) as [Spot, Spot];
  const tag = stand?.own.tag ?? 0;
  const cells = laid.page.cells.filter(({ at }) => (on[at] ?? 0) === tag && laid.part.isThere[at]);
  const seen = stand?.camera.isBack ? cells.filter(({ at }) => at === stand.own.at) : cells;
  return seen.flatMap(({ at, isBare }): readonly Met[] => {
    const own = slabOf(laid, at);
    const rect = { ...own, x: own.x + corner[0], y: own.y + corner[1] };
    const low = (floor + (foot[at] ?? 0)) * open;
    const far = isBare ? undefined : meets(from, to, rect, low, low + (thick[at] ?? 0) * open);
    return far === undefined ? [] : [[pathOf(laid.page, at), far]];
  });
}
/** What a line from the eye through this point of the window meets first. */
function nearestAt(surface: Surface, at: Point, stands: readonly Stand[]): string | undefined {
  const { view, sheets } = surface;
  const { eye, rise, open } = surface.camera as Camera;
  const above = (eye[2] * open) / rise / view.zoom;
  const line = [
    [view.x + eye[0] / view.zoom, view.y + eye[1] / view.zoom, above],
    [...surface.pointAt(at), 0],
  ] as const satisfies readonly [Spot, Spot];
  const onStand = (one: Stand): readonly Met[] => [
    ...metOn(one.sheet, line, open, -one.own.foot, one),
    ...one.inside.flatMap(onStand),
  ];
  const all = [
    ...sheets.all.flatMap((sheet) => metOn(sheet, line, open, floorOf(sheets.all, sheet))),
    ...stands.flatMap(onStand),
  ];
  // Of two that begin at the same point, one lies on the other one, and comes later.
  return (
    all.reduce<Met>((one, two) => (two[1] <= one[1] ? two : one), ["", Infinity])[0] || undefined
  );
}
const isIn = (one: Rect, two: Rect): boolean =>
  ([0, 1] as const).every(
    (way) => start(one, way) >= start(two, way) - 1 && end(one, way) <= end(two, way) + 1,
  );
/** With too little room, boxes lie in each other or stick out of their page. Then nobody can say which one is nearer. */
function isCrowded(surface: Surface, paths: readonly (string | undefined)[]): boolean {
  const rects = paths.flatMap((path) => {
    const [own, page] = [path, path?.split(".")[0]].map((one) => one && seenRect(surface, one));
    return own && page ? [{ own, page }] : [];
  });
  const [one, two] = rects;
  return (
    rects.some(({ own, page }) => !isIn(own, page)) ||
    (one !== undefined && two !== undefined && common(one.own, two.own) > 0)
  );
}
/** No words on edges, and nothing counts from beside it. */
const EXACT = { ...MOUSE, near: 0, least: { wide: 1e9, high: 0 } };
const LETTERS = { lettering: { zoom: 1, wideOf: widths } as unknown as Lettering };

/** Looks at this many points of a board from the side: how often a hand means there what one really sees. */
function countOn(
  surface: Surface,
  dice: Dice,
  points: number,
): { right: number; wrong: number; onTurned: number } {
  const stands = standsFor(surface);
  const count = { right: 0, wrong: 0, onTurned: 0 };
  for (let n = 0; n < points; n++) {
    const at: Point = [dice.from(0, surface.pane.wide), dice.from(0, surface.pane.high)];
    const [near, seen] = [nearestAt(surface, at, stands), slabAt(surface, at, EXACT, LETTERS)];
    if (near === seen?.path) {
      count.right += Number(seen !== undefined);
      count.onTurned += Number(seen !== undefined && heightsOn(seen.sheet.laid).on !== undefined);
    } else if (!isCrowded(surface, [near, seen?.path])) {
      count.wrong++;
    }
  }
  return count;
}
it("means what one really sees there, on boards with turned pages and turned boxes in each other", () => {
  for (const [seed, most] of [
    [61, 50],
    [62, 170],
  ] as const) {
    const dice = new Dice(seed);
    let [right, wrong, onTurned] = [0, 0, 0];
    for (let k = 0; k < 66; k++) {
      const surface = surfaceWith(anyBoard(dice, most));
      const any = within([dice.from(-60, 60), dice.from(-60, 60)]);
      surface.turnTo(TURNS[(k % 6) + 1] ?? any, true);
      surface.view = { x: dice.from(0, 1300), y: dice.from(0, 850), zoom: dice.from(0.4, 1.3) };
      const found = countOn(surface, dice, 25);
      [right, wrong, onTurned] = [
        right + found.right,
        wrong + found.wrong,
        onTurned + found.onTurned,
      ];
    }
    expect(onTurned).toBeGreaterThan(300);
    // Some of them would need two turns, one for each half.
    expect(wrong / right, `${wrong} of ${right}`).toBeLessThan(0.004);
  }
});

it("means the higher edge of a turned page also where a page behind it floats nearly as high", () => {
  const text = `Map: 500 x 400, turned 80 left
Base: 300 x 100
Float: 300 x 400, 290 in front of Base
`;
  const surface = surfaceWith(text, { Map: [0, 0], Base: [2000, 0], Float: [560, 0] });
  // From far to the left, that edge is in front of the other page.
  surface.turnTo([0, 56], true);
  surface.view = { x: 500, y: 200, zoom: 0.5 };
  const { on } = faceOf(surface, "Map") as { on: Tilt };
  const [float, floats] = [seenRect(surface, "Float") as Rect, faceOf(surface, "Float") as number];
  let count = 0;
  for (let k = 0; k < 400; k++) {
    const point: Point = [499 - (k % 20) * 5, 1 + Math.floor(k / 20) * 20];
    const at = surface.seen(point, { on, height: 8 });
    if (holds(float, surface.pointAt(at, floats))) {
      expect(slabAt(surface, at, EXACT, LETTERS)?.path, `${point.join()}`).toBe("Map");
      count++;
    }
  }
  expect(count).toBeGreaterThan(20);
});

it("means something high in front of a turned page, although it stands on a page that is somewhere else", () => {
  // From the left, only the upper part of that box is in front of the lower edge, and nothing of its page.
  const surface = surfaceWith(
    "Map: 500 x 400, turned 70 left\n  In: rest\nTower: 200 x 400\n  Top: rest, 250 thick\n",
    { Map: [0, 0], Tower: [-260, 0] },
  );
  surface.turnTo([0, 56], true);
  surface.view = { x: 0, y: 200, zoom: 0.6 };
  const { right, wrong, onTurned } = countOn(surface, new Dice(65), 600);
  expect(wrong).toBe(0);
  expect(Math.min(onTurned, right - onTurned)).toBeGreaterThan(20);
});

it("means what one sees of a wall that goes on behind whoever looks, and of what stands on it", () => {
  const dice = new Dice(64);
  const row = (name: string): string =>
    `  ${name}: rest, row\n    ${name}0: rest\n    ${name}1: button "Go"\n    ${name}2: rest\n`;
  const text = `Wall: 2400 x 900, turned 70 left\n${["A", "B", "C"].map(row).join("")}Far: 390 x 844\n`;
  const surface = surfaceWith(text, { Wall: [0, 0], Far: [2800, 0] });
  const count = { wrong: 0, onTurned: 0 };
  for (let k = 0; k < 60; k++) {
    surface.turnTo(within([dice.from(-56, 56), dice.from(-56, 56)]), true);
    surface.view = { x: dice.from(0, 2400), y: dice.from(0, 900), zoom: dice.from(0.5, 1.5) };
    const { wrong, onTurned } = countOn(surface, dice, 25);
    count.wrong += wrong;
    count.onTurned += onTurned;
  }
  expect(count.onTurned).toBeGreaterThan(100);
  expect(count.wrong).toBe(0);
});

it("means nothing on a turned box that has gone past the eye, because nobody sees that", () => {
  const surface = surfaceWith('Page: 400 x 400, turned 50 left\n  Go: button "Go", 300 high\n');
  // One looks right along that page. The further to the left the view is, the higher above the page the eye is.
  surface.turnTo([0, -40], true);
  const eyeAt = (x: number): number => {
    surface.view = { x, y: 200, zoom: 1 };
    return standsFor(surface)[0]?.camera.eye[2] ?? 0;
  };
  const [from, to] = [eyeAt(0), eyeAt(-100)];
  const page = seenRect(surface, "Page.Go") as Rect;
  /** All that a hand means on that button and beside it, when the eye is so high above the page. */
  const meantFrom = (height: number): ReadonlySet<string | undefined> => {
    expect(eyeAt(((height - from) / (to - from)) * -100)).toBeCloseTo(height, 6);
    const found = new Set<string | undefined>();
    const { on } = faceOf(surface, "Page") as { on: Tilt };
    for (let k = 0; k < 600; k++) {
      const [x, y] = [page.x + (page.wide * (k % 30)) / 29, page.y + 15 * Math.floor(k / 30)];
      found.add(
        slabAt(surface, surface.seen([x, y], { on, height: k % 23 }), EXACT, LETTERS)?.path,
      );
    }
    return found;
  };
  // The face of the button is 22 pixels high.
  expect(meantFrom(60)).toContain("Page.Go");
  expect(meantFrom(16)).toContain("Page");
  expect(meantFrom(16)).not.toContain("Page.Go");
});

it("means a turned box where it belongs, also while one still sees it on its way to there", () => {
  const surface = surfaceWith(`Page: row, 700 x 400
  Side: 100 wide
  Card: 200 x 100, turned 40 left
    In: 60 high
`);
  surface.turnTo([28, 36], true);
  const [before] = standsFor(surface);
  surface.make([{ do: "set", box: "Page.Side", facts: { wide: 300 } }]);
  const [after] = standsFor(surface);
  expect((after?.tilt.middle ?? 0) - (before?.tilt.middle ?? 0)).toBe(200);
  // The painter still draws it where it was.
  const { view, camera, inPicture } = surface;
  const [drawn] = standsIn({ sheets: inPicture, view, camera: camera as Camera });
  expect(drawn?.tilt).toEqual(before?.tilt);
});

it("gives the painter the same camera for a turned box that everybody else sees it through", () => {
  const dice = new Dice(63);
  const count = { alone: 0, inside: 0, back: 0 };
  for (let board = 0; board < 40; board++) {
    const surface = surfaceWith(anyBoard(dice, 170));
    surface.turnTo(within([dice.from(-60, 60), dice.from(-60, 60)]), true);
    surface.view = { x: dice.from(0, 1300), y: dice.from(0, 850), zoom: dice.from(0.4, 0.8) };
    const { view, pane } = surface;
    const look = ({ sheet, own, camera, tilt, inside }: Stand): void => {
      inside.forEach(look);
      const over = own.top * view.zoom * camera.rise;
      if (over > camera.most) {
        // Whatever has gone past the eye is right below it for whoever asks.
        return;
      }
      const { x, y, wide, high } = seenRect(surface, pathOf(sheet.laid.page, own.at)) as Rect;
      for (const point of [
        [x, y],
        [x + wide, y + high],
      ] as const) {
        const seen = surface.seen(point, { on: tilt, height: own.top });
        const flat = onPane(view, pane, point);
        const [toX, toY] = turned(camera, pane, flat, over);
        expect(Math.hypot(seen[0] - toX, seen[1] - toY), tilt.on ? "inside" : "alone").toBeLessThan(
          1e-6,
        );
      }
      count[tilt.on ? "inside" : "alone"]++;
      count.back += Number(camera.isBack === true);
    };
    standsFor(surface).forEach(look);
  }
  expect(Math.min(count.alone, count.inside, count.back)).toBeGreaterThan(10);
});
