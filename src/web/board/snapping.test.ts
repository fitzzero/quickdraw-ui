// What a rough hand gets on a board that somebody has open: pages in a row, boxes as large as their neighbors, a tick on a
// phone, and lines that the others see as well. And nothing of it with the key that lets go of everything.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { wrongHand } from "#board/check";
import type { Point, Rect, Span } from "#board/rect";
import { Dice, tidyPage, treeOf } from "#board/robot";
import { onPane } from "#board/view";
import { writeText } from "#bones/text";
import { entries } from "#bones/tree";
import type { Act, Over } from "#web/board/act";
import { FINGER, MOUSE, type Reach, seenRect } from "#web/board/aim";
import { Carry } from "#web/board/carry";
import { DrawBox } from "#web/board/draw-box";
import { DrawPage } from "#web/board/draw-page";
import { surfaceWith } from "#web/board/fixture";
import { gripsFor } from "#web/board/grips";
import { planFor, put } from "#web/board/make";
import { PlacePage } from "#web/board/place";
import type { Desk } from "#web/board/press";
import { PutPage } from "#web/board/put-page";
import { PutThing } from "#web/board/put-thing";
import type { Sheet } from "#web/board/sheets";
import { Stretching } from "#web/board/stretch";
import type { Surface } from "#web/board/surface";

vi.setConfig({ testTimeout: 60_000 });
beforeEach(() => {
  // A board looks no longer than 3.5 milliseconds at each move where that goes, and then goes on with the next one. On a
  // slow machine that isn't enough for one move. Here time stands still, so each of them gets its answer at once.
  vi.spyOn(performance, "now").mockReturnValue(0);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const HOME = `Home: screen, 390 x 844
  Head: 60 high
  Row: row
    Save: button "Save", 120 wide
    Cancel: button "Cancel", 88 wide
  Photo: picture, 200 high
`;
const nothing = (): void => {};
const PRESSING = { thing: undefined, isAnywhere: true, onMade: nothing };
const sheetOf = (surface: Surface, name: string): Sheet => {
  const sheet = surface.sheetNamed(name);
  if (!sheet) {
    throw new Error(`there is no page ${name}`);
  }
  return sheet;
};
/** The hand goes there in one step, or in a few. It waits at each of them until nothing is worked out any more. */
function pull(surface: Surface, act: Act, ...way: readonly Point[]): Act {
  surface.act = act;
  for (const at of way) {
    do {
      act.move(at);
    } while (act.isBusy);
  }
  return act;
}
function letGo(surface: Surface, act: Act): void {
  surface.act = undefined;
  act.end();
}
/** Those of the lines that have a word, and how many have none. */
const said = ({ tells }: Act): readonly (string | undefined)[] =>
  (tells?.lines ?? []).map(([, , , , says]: Span) => says);
const placesOf = ({ copy }: Surface): Readonly<Record<string, Point>> =>
  Object.fromEntries(copy.places);

/** A hand that means this place, but is off by up to so many pixels of the window. */
const roughly = ([x, y]: Point, by: number, { view: { zoom } }: Surface, dice: Dice): Point => [
  x + dice.from(-by, by) / zoom,
  y + dice.from(-by, by) / zoom,
];
describe("whoever puts three pages into a row without looking closely", () => {
  const HANDS: readonly (readonly [name: string, reach: Reach, by: number])[] = [
    ["a mouse", MOUSE, 7],
    ["a thumb", FINGER, 13],
  ];
  it.each(HANDS)("gets them into one with %s that carries them there", (_, reach, by) => {
    for (let seed = 0; seed < 60; seed++) {
      const dice = new Dice(seed);
      const text = `${HOME}\nCart: screen, 390 x 844\n\nPay: screen, 390 x 844\n`;
      const surface = surfaceWith(text, { Home: [0, 0], Cart: [480, 0], Pay: [1700, 700] });
      surface.view = { x: 700, y: 400, zoom: dice.pick([0.35, 0.5, 0.8]) };
      const from: Point = [1800, 800];
      const act = new PlacePage(surface, sheetOf(surface, "Pay"), from, reach);
      pull(surface, act, [1500, 500], roughly([1060, 100], by, surface, dice));
      expect(said(act), `seed ${seed}`).toEqual([undefined, "90", "90"]);
      letGo(surface, act);
      expect(placesOf(surface)["Pay"], `seed ${seed}`).toEqual([960, 0]);
    }
  });
  it.each(HANDS)("gets them into one with %s that only presses beside them", (_, reach, by) => {
    for (let seed = 0; seed < 60; seed++) {
      const dice = new Dice(seed);
      const surface = surfaceWith(HOME, { Home: [0, 0] });
      surface.view = { x: 700, y: 400, zoom: dice.pick([0.35, 0.5, 0.8]) };
      const press = (middle: number): number => {
        const act = new PutPage(surface, PRESSING, reach);
        // Nobody sees the edges of a page that isn't there yet. So a hand is further off than when it carries one.
        act.move(roughly([middle, 422], by * 1.5, surface, dice));
        act.end();
        const [left = 0, top] = Object.values(placesOf(surface)).at(-1) ?? [];
        expect(top, `seed ${seed}`).toBe(0);
        return left;
      };
      // The third one about as far from the second one as that is from the first.
      const two = press(700);
      expect(press(two + two + 195), `seed ${seed}`).toBe(two * 2);
    }
  });
  it("gets the second one as high up as the first when it's drawn 15 pixels lower", () => {
    const surface = surfaceWith(HOME, { Home: [0, 0] });
    surface.view = { x: 500, y: 300, zoom: 0.8 };
    const alone = { slack: 0, thing: undefined, onMade: nothing };
    const act = pull(surface, new DrawPage(surface, [500, 15], alone, MOUSE), [700, 500]);
    letGo(surface, act);
    expect(placesOf(surface)["Page"]?.[1]).toBe(0);
  });
});

describe("a box that somebody pulls", () => {
  const LEFT = 0;
  const edgeOf = (surface: Surface, box: string, way: 0 | 1): readonly [Act, Point] => {
    surface.view = { x: 195, y: 422, zoom: 1 };
    surface.pick(box);
    const { x = 0, y = 0, wide = 0, high = 0 } = seenRect(surface, box) ?? {};
    const at: Point = way === 0 ? [x + wide, y + high / 2] : [x + wide / 2, y + high];
    const grips = gripsFor(surface).filter((grip) => grip.way === way && grip.isEnd);
    return [new Stretching(surface, sheetOf(surface, "Home"), grips, at, MOUSE), at];
  };
  it("gets as wide as its neighbor, and one reads whose size that is", () => {
    const surface = surfaceWith(HOME, { Home: [LEFT, 0] });
    const [act, [x, y]] = edgeOf(surface, "Home.Row.Save", 0);
    pull(surface, act, [x - 37, y + 9]);
    expect(said(act)).toEqual(["88 as Cancel", ""]);
    letGo(surface, act);
    expect(writeText(surface.copy.shown)).toContain('"Save": button, 88 wide');
  });
  it("never goes back and forth while the hand trembles, also where it grows to both sides", () => {
    const dice = new Dice(9);
    let count = 0;
    for (let turn = 0; turn < 160; turn++) {
      const page = tidyPage(turn);
      const surface = surfaceWith(writeText(treeOf(page)), { Page: [0, 0] });
      surface.view = { x: 195, y: 422, zoom: dice.pick([0.5, 1, 1.6]) };
      const { path } = dice.pick(entries(treeOf(page)).filter((one) => one.path.includes(".")));
      surface.pick(path);
      const grip = dice.pick(gripsFor(surface));
      const rect = seenRect(surface, path);
      if (!grip || !rect) {
        continue;
      }
      const sheet = sheetOf(surface, "Page");
      const from: Point = [rect.x + rect.wide, rect.y + rect.high];
      const act = new Stretching(surface, sheet, [grip], from, MOUSE);
      const by = dice.from(-60, 60);
      const seen = Array.from({ length: 12 }, () => {
        const off = by + dice.from(-2, 2) / surface.view.zoom;
        act.move([from[0] + off, from[1] + off]);
        return JSON.stringify([act.tells.draft, act.tells.lines]);
      });
      const changes = seen.filter((one, k) => k > 0 && one !== seen[k - 1]);
      expect(new Set(seen).size, `turn ${turn}, ${path}: ${seen.join("\n")}`).toBe(
        changes.length + 1,
      );
      count += grip.share < 1 ? 1 : 0;
    }
    expect(count).toBeGreaterThan(5);
  });
  it("is as high as the one below it when somebody draws it about as high", () => {
    const text = `Home: screen, 390 x 844
  Head: 60 high
  Photo: picture, 200 high
  Foot: 92 high
`;
    const surface = surfaceWith(text, { Home: [0, 0] });
    surface.view = { x: 195, y: 422, zoom: 1 };
    const foot = seenRect(surface, "Home.Foot");
    const top = (foot?.y ?? 0) + (foot?.high ?? 0) + 8;
    const act = new DrawBox(surface, sheetOf(surface, "Home"), [14, top], MOUSE);
    pull(surface, act, [200, top + 40], [376, top + 87]);
    expect(said(act)).toEqual(["92 as Foot", ""]);
    letGo(surface, act);
    expect(writeText(surface.copy.shown)).toContain("  Box: 92 high");
  });
});

/** Each thing that a hand can pull or press, right beside something that it could click into. */
const ACTS: Readonly<Record<string, (surface: Surface, reach: Reach) => readonly [Act, Point]>> = {
  "carries a page": (surface, reach) => [
    new PlacePage(surface, sheetOf(surface, "Cart"), [900, 20], reach),
    [905, 95],
  ],
  "presses for a page": (surface, reach) => [new PutPage(surface, PRESSING, reach), [1155, 430]],
  "draws a page": (surface, reach) => {
    const alone = { slack: 0, thing: undefined, onMade: nothing };
    return [new DrawPage(surface, [965, 6], alone, reach), [1200, 500]];
  },
  "draws a part of a back end": (surface, reach) => {
    const alone = { slack: 0, thing: "service", onMade: nothing } as const;
    return [new DrawPage(surface, [965, 6], alone, reach), [1350, 90]];
  },
  "makes a page larger": (surface, reach) => {
    surface.pick("Cart");
    const grips = gripsFor(surface).filter(({ way, isEnd }) => way === 1 && isEnd);
    const act = new Stretching(surface, sheetOf(surface, "Cart"), grips, [600, 700], reach);
    return [act, [600, 838]];
  },
  "makes a box larger": (surface, reach) => {
    surface.pick("Home.Head");
    const { x = 0, y = 0, high = 0 } = seenRect(surface, "Home.Head") ?? {};
    const grips = gripsFor(surface).filter(({ way, isEnd }) => way === 1 && isEnd);
    const act = new Stretching(surface, sheetOf(surface, "Home"), grips, [x, y + high], reach);
    return [act, [x, y + 195]];
  },
  "draws a box": (surface, reach) => {
    const photo = seenRect(surface, "Home.Photo");
    const top = (photo?.y ?? 0) + (photo?.high ?? 0) + 8;
    return [new DrawBox(surface, sheetOf(surface, "Home"), [14, top], reach), [376, top + 196]];
  },
};
const newBoard = (): Surface => {
  const text = `${HOME}\nCart: screen, 390 x 700\n`;
  const surface = surfaceWith(text, { Home: [0, 0], Cart: [480, 0] });
  surface.view = { x: 700, y: 400, zoom: 1 };
  surface.pane = { wide: 3000, high: 2000, top: 0, bottom: 0, side: 0 };
  return surface;
};
const snapped = (act: Act): boolean => {
  const { lines = [] } = act.tells ?? {};
  // How large it is, one reads in any case.
  return lines.some(([, , , , says]) => says === undefined || / as |^90$/.test(says));
};
describe.each(Object.entries(ACTS))("a hand that %s", (_, begin) => {
  it("clicks into something, and into nothing while somebody holds the key for that", () => {
    const surface = newBoard();
    const [act, at] = begin(surface, MOUSE);
    const seen = (): boolean => {
      if (act instanceof PutPage) {
        // Nobody else hears of a page that somebody only thinks about.
        const lines: (readonly Span[])[] = [];
        act.show({
          box: nothing,
          tint: {},
          view: { zoom: 1 },
          spans: lines.push.bind(lines),
        } as never);
        return (lines[0]?.length ?? 0) > 0;
      }
      return snapped(act);
    };
    pull(surface, act, at);
    expect(seen()).toBe(true);
    // The hand holds still, and yet it's asked once more.
    surface.isLoose = true;
    expect(act.isBusy).toBe(true);
    act.move(at);
    expect([seen(), act.isBusy]).toEqual([false, false]);
    surface.isLoose = false;
    expect(act.isBusy).toBe(true);
    act.move(at);
    expect([seen(), act.isBusy]).toEqual([true, false]);
  });
  it("ticks once on a phone, and never with a mouse", () => {
    const vibrate = vi.fn();
    vi.stubGlobal("navigator", { vibrate });
    for (const [reach, times] of [
      [MOUSE, 0],
      [FINGER, 1],
    ] as const) {
      const surface = newBoard();
      const [act, [x, y]] = begin(surface, reach);
      pull(surface, act, [x, y], [x + 1, y], [x, y + 1], [x, y]);
      expect(vibrate).toHaveBeenCalledTimes(times);
    }
    expect(vibrate).toHaveBeenCalledWith(5);
  });
  it("tells the others something that every server takes", () => {
    const surface = newBoard();
    const [act, at] = begin(surface, FINGER);
    pull(surface, act, at);
    expect(wrongHand(act.tells ?? {})).toBeUndefined();
  });
});

it("doesn't tick while a page stays in line with those that it was in line with before", () => {
  const vibrate = vi.fn();
  vi.stubGlobal("navigator", { vibrate });
  const surface = newBoard();
  const act = new PlacePage(surface, sheetOf(surface, "Cart"), [900, 20], FINGER);
  pull(surface, act, [905, 24], [940, 14]);
  expect(vibrate).toHaveBeenCalledTimes(0);
  pull(surface, act, [940, 90]);
  expect(vibrate).toHaveBeenCalledTimes(1);
});
it("ticks when a box that somebody carries finds another place, but not when it's taken", () => {
  const vibrate = vi.fn();
  vi.stubGlobal("navigator", { vibrate });
  const surface = newBoard();
  const { x = 0, y = 0 } = seenRect(surface, "Home.Head") ?? {};
  const act = new Carry(surface, sheetOf(surface, "Home"), "Home.Head", [x + 50, y + 20], FINGER);
  pull(surface, act, [x + 50, y + 22], [x + 51, y + 25]);
  expect(vibrate).toHaveBeenCalledTimes(0);
  // Below the photo, and there it stays while the hand goes on a bit.
  const photo = seenRect(surface, "Home.Photo");
  const below = (photo?.y ?? 0) + (photo?.high ?? 0);
  pull(surface, act, [x + 50, below + 10], [x + 52, below + 13]);
  expect(vibrate).toHaveBeenCalledTimes(1);
  // On another page, that's something new.
  pull(surface, act, [600, 300]);
  expect(vibrate).toHaveBeenCalledTimes(2);
});

it("puts a page down exactly where one has seen it before the press, also where it only just holds on", () => {
  const surface = newBoard();
  const { tools } = surface;
  tools.chooseBy("p");
  const at: Point = [1160, 377];
  const press = {
    ...{ at: onPane(surface.view, surface.pane, at), reach: MOUSE, tool: tools.now },
    ...{ target: undefined, edges: [] },
  };
  const desk = { made: nothing } as unknown as Desk;
  const plan = planFor(press, surface, desk);
  surface.plan = plan;
  let seen: Rect | undefined;
  const over = {
    ...{ tint: {}, view: { zoom: 1 }, spans: nothing },
    box: (rect: Rect) => {
      seen = rect;
    },
  } as unknown as Over;
  // Into the row, and then out of it by more than a new hand could be off.
  plan?.move([1160, 360]);
  plan?.move(at);
  plan?.show(over);
  put(press, surface, desk);
  expect([seen?.x, seen?.y]).toEqual([960, 0]);
  expect(placesOf(surface)["Page"]).toEqual([960, 0]);
});

it("puts a thing down as large as its neighbor, and one sees that before anybody has pressed", () => {
  const text = `Home: screen, 390 x 844
  Head: 60 high
  Face: picture, 124 x 116
`;
  const surface = surfaceWith(text, { Home: [0, 0] });
  surface.view = { x: 195, y: 422, zoom: 1 };
  const act = new PutThing(surface, sheetOf(surface, "Home"), MOUSE, { thing: "picture" });
  pull(surface, act, [200, 400]);
  const [ghost] = act.ghosts;
  const line = "Picture: picture, 124 x 116";
  expect(ghost && writeText(ghost.laid.tree)).toContain(line);
  letGo(surface, act);
  expect(writeText(surface.copy.shown)).toContain(line);
});
