// Ben follows Ada: he sees what she looks at, and from the same side. Time only passes with each picture here.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MEANS, widths } from "#board/fixture";
import { cornersOf } from "#board/keep";
import { holds, type Point, type Rect } from "#board/rect";
import { Dice } from "#board/robot";
import { FRONT, isFace, type Turn, TURNS, within } from "#board/turn";
import { clearIn, type View } from "#board/view";
import { alone, type Hand, type Who } from "#board/wire";
import { Following } from "#web/board/follow";
import { look } from "#web/board/look";
import { rectOn, type Sheet } from "#web/board/sheets";
import { Surface } from "#web/board/surface";

type Person = Parameters<ConstructorParameters<typeof import("#web/board/people").People>[0]>[0];
/** A press on somebody's sign. The signs themselves are HTML. */
let press: (person: Person, isByHand: boolean) => void = () => {};
vi.mock("#web/board/people", () => ({
  People: function People(onPress: typeof press) {
    press = onPress;
    return { show: () => undefined };
  },
}));
let isStill = false;
beforeEach(() => {
  isStill = false;
  vi.useFakeTimers();
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal("matchMedia", () => ({
    get matches(): boolean {
      return isStill;
    },
  }));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const [ADA, AGENT]: readonly Who[] = [
  { id: "ada", name: "Ada" },
  { id: "ada", name: "Ada's agent", isAgent: true },
];
const [, LEFT, RIGHT, TABLE] = TURNS as readonly [Turn, Turn, Turn, Turn];
const PAGES = Array.from({ length: 9 }, (_, k) => `Page ${k}`);
/** Nine pages in three rows, so far apart that one never sees all of them from near. */
const TEXT = PAGES.map((name) => `${name}: screen, 390 x 844\n  Card: 200 high\n`).join("");
const PLACES = Object.fromEntries(
  PAGES.map((name, k) => [name, [(k % 3) * 1900, Math.floor(k / 3) * 1500]] as const),
);

/** It lies on the empty board between the pages. */
const NOTE = { id: "one", says: "1 Far out", at: [1000, 1100] } as const;

class Window {
  readonly surface: Surface;
  readonly following: Following;
  /** Whether Ada is here right now. */
  isAway = false;
  /** So many pictures it has painted, and so many of them since anything has moved. */
  pictures = 0;
  private idle = 0;
  private readonly press: typeof press;
  private isAwake = false;

  constructor() {
    const wire = alone({ n: 0, text: TEXT, beside: { places: PLACES, notes: [NOTE] } });
    const wake = (): void => {
      this.isAwake = true;
    };
    const ears = { wake, refresh: () => {}, follow: () => {}, say: () => {} };
    this.surface = new Surface(wire, { ...MEANS, wideOf: widths }, ears);
    this.surface.pane = { wide: 1400, high: 900, top: 46, bottom: 78, side: 24 };
    this.surface.strokes.open();
    const people = (): readonly { who: Who; isAway: boolean }[] => [
      { who: ADA as Who, isAway: this.isAway },
      { who: AGENT as Who, isAway: false },
    ];
    const others = {
      get people(): ReturnType<typeof people> {
        return people();
      },
      colorOf: () => 0,
    };
    this.following = new Following(this.surface, { others, press: (does) => does(), fly: wake });
    this.press = press;
    this.look("Page 0");
  }
  look(page: string): void {
    look(this.surface, page);
    this.rest();
  }
  /** So long, with a picture every 16 milliseconds as long as anything moves. */
  pass(time: number): void {
    for (let gone = 0; gone < time; gone += 16) {
      vi.advanceTimersByTime(16);
      if (this.isAwake) {
        this.pictures++;
        this.isAwake = false;
        const { surface } = this;
        const before = [...Object.values(surface.view), ...surface.angle.at].join();
        this.following.step();
        const passed = isStill ? Number.POSITIVE_INFINITY : 16;
        // In the order of `Stage`.
        const moves = [surface.move(passed), surface.angle.step(passed)];
        this.isAwake ||= moves.includes(true);
        const now = [...Object.values(surface.view), ...surface.angle.at].join();
        this.idle = now === before ? this.idle + 1 : 0;
      }
    }
  }
  /**
   * Longer than any flight, and than it takes until the view goes after somebody. Then nothing runs any more. And as soon as
   * everything was there, it has painted hardly another picture.
   */
  rest(): void {
    this.pass(4000);
    const { pictures } = this;
    this.pass(200);
    expect(this.pictures).toBe(pictures);
    expect(this.idle).toBeLessThan(6);
    this.idle = 0;
  }
  hear(hand: Hand, by = ADA as Who, page = "hers"): void {
    this.following.hear(by, hand, page);
  }
  follow(who = ADA as Who): void {
    const isFollowed = this.following.whom === who;
    this.press({ who, isFollowed, color: 0, isAway: false }, true);
  }
  /** Whether all of a page is in sight, where no bar is. */
  sees(page: string): boolean {
    return this.isInSight(rectOn(this.surface.sheetNamed(page) as Sheet));
  }
  isInSight(rect: Rect): boolean {
    const { surface } = this;
    const room = clearIn(surface.pane);
    return cornersOf(rect).every((at) => holds(room, surface.seen(at), 0.5));
  }
  get turn(): Turn {
    return this.surface.angle.at;
  }
}
/** What the window of somebody says who looks from there, with one of the pages selected. */
const from = (turn: Turn | undefined, box: string): Hand => ({
  ...{ box, does: "looks" },
  ...(turn && { turn }),
});
/** The same with nothing selected, and with her mouse at this point of the board. */
const at = (turn: Turn | undefined, point: Point): Hand => ({
  ...{ at: point, does: "looks" },
  ...(turn && { turn }),
});

it("sees all that she looks at, from the side from which she does", () => {
  const ben = new Window();
  ben.hear(from(undefined, "Page 0"));
  ben.follow();
  ben.rest();
  for (const [turn, page] of [
    [LEFT, "Page 0"],
    [LEFT, "Page 4"],
    [TABLE, "Page 4"],
    [RIGHT, "Page 8"],
    [undefined, "Page 8"],
    [[-20, 30], "Page 2"],
    [undefined, "Page 0"],
  ] as const) {
    ben.hear(from(turn, page));
    ben.rest();
    expect(ben.turn, page).toEqual(turn ?? FRONT);
    expect(ben.sees(page), `${page} from ${ben.turn.join()}`).toBe(true);
    // From near enough to read it.
    expect(ben.surface.view.zoom).toBeGreaterThan(0.5);
    expect(ben.following.whom).toBe(ADA);
  }
});

it("turns along while everything stays in sight, and ends exactly where it began", () => {
  const dice = new Dice(7);
  for (let board = 0; board < 40; board++) {
    const ben = new Window();
    // In a narrow window, hardly anything beside the page has room.
    const wide = dice.from(380, board % 4 < 2 ? 600 : 1900);
    const size = { wide: Math.round(wide), high: Math.round(dice.from(600, 1100)) };
    ben.surface.pane = { ...ben.surface.pane, ...size };
    ben.hear(from(undefined, "Page 4"));
    ben.follow();
    ben.rest();
    const { view } = ben.surface;
    if (board % 2 === 0) {
      // He only begins when she already looks from there.
      ben.follow();
    }
    for (const turn of [dice.pick([LEFT, RIGHT, TABLE]), TABLE, LEFT, RIGHT, undefined]) {
      ben.hear(from(turn, "Page 4"));
      if (!ben.following.whom) {
        ben.follow();
      }
      for (let time = 0; time < 500; time += 16) {
        ben.pass(16);
        const where = `on the way to ${turn?.join()} in ${JSON.stringify(size)}`;
        expect(ben.sees("Page 4"), where).toBe(true);
      }
      ben.rest();
      expect(ben.turn).toEqual(turn ?? FRONT);
    }
    expect(ben.surface.view).toEqual(view);
  }
});

it("gets to the same view whenever she turns, also while it's on its way or the window changes", () => {
  const dice = new Dice(29);
  /** Where it ends when she goes to another page and turns there. `wait` says how long it is until something else happens. */
  const endOf = (turns: readonly (Turn | undefined)[], wait: () => number): View => {
    const ben = new Window();
    ben.follow();
    for (const turn of [LEFT, undefined]) {
      ben.hear(from(turn, "Page 0"));
      ben.rest();
    }
    ben.hear(from(undefined, "Page 8"));
    // Until then, she could still only come by. Now he begins to fly.
    ben.pass(304);
    ben.pass(wait() * 3);
    const changes = turns.map((turn) => [
      (): void => ben.hear(from(turn, "Page 8")),
      (): void => {
        ben.surface.pane = { ...ben.surface.pane, wide: ben.surface.pane.wide + 40 };
        ben.surface.ears.wake();
      },
    ]);
    for (const change of changes.flatMap((both) => dice.shuffle(both))) {
      change();
      ben.pass(wait());
    }
    ben.rest();
    expect(ben.turn).toEqual(turns.at(-1) ?? FRONT);
    return ben.surface.view;
  };
  for (const turns of [[LEFT], [LEFT, undefined], [TABLE, RIGHT], [LEFT, TABLE, undefined]]) {
    const calm = endOf(turns, () => 4000);
    for (let k = 0; k < 60; k++) {
      const waits: number[] = [];
      const wait = (): number => {
        waits.push(dice.pick([0, 16, dice.from(0, 600), dice.from(0, 600)]));
        return waits.at(-1) ?? 0;
      };
      const { x, y, zoom } = endOf(turns, wait);
      const off = Math.hypot(x - calm.x, y - calm.y) * zoom + Math.abs(zoom / calm.zoom - 1) * 1000;
      expect(off, `${turns.join(" | ")} after ${waits.join()}`).toBeLessThan(0.1);
    }
  }
});

it("turns off to the new view at once when she turns while he's on his way", () => {
  for (const time of [0, 16, 300, 900]) {
    const ben = new Window();
    ben.follow();
    for (const turn of [LEFT, undefined]) {
      ben.hear(from(turn, "Page 0"));
      ben.rest();
    }
    ben.hear(from(undefined, "Page 8"));
    ben.pass(304 + time);
    const { ahead } = ben.surface;
    expect(ahead).toBeDefined();
    ben.hear(from(LEFT, "Page 8"));
    ben.pass(16);
    const next = ben.surface.ahead;
    expect(next).not.toEqual(ahead);
    ben.rest();
    expect(ben.surface.view, `${time}`).toEqual(next);
  }
});

it("is there with one picture for whoever wants less motion", () => {
  isStill = true;
  const ben = new Window();
  ben.follow();
  ben.rest();
  for (const turn of [LEFT, RIGHT, undefined]) {
    ben.hear(from(turn, "Page 0"));
    ben.pass(16);
    expect(ben.turn).toEqual(turn ?? FRONT);
    expect(ben.sees("Page 0")).toBe(true);
    const { view } = ben.surface;
    ben.rest();
    expect(ben.surface.view).toEqual(view);
  }
});

it("begins from any side, and gets to hers", () => {
  for (const [own, hers, time] of [
    [LEFT, undefined],
    [LEFT, LEFT],
    [LEFT, RIGHT],
    [FRONT, TABLE],
    // He is on his way back to the front, or there already.
    [LEFT, undefined, 48],
    [LEFT, RIGHT, 48],
    [LEFT, TABLE, 4000],
  ] as const) {
    const ben = new Window();
    ben.surface.turnTo(own);
    ben.rest();
    // He has pushed the board from there, so only half of the page is still in sight.
    ben.surface.push({ ...ben.surface.view, x: ben.surface.view.x + 700 });
    if (time) {
      ben.surface.turnTo(FRONT);
      ben.pass(time);
    }
    ben.hear(from(hers, "Page 0"));
    ben.follow();
    ben.rest();
    expect(ben.turn).toEqual(hers ?? FRONT);
    expect(ben.sees("Page 0"), `from ${own.join()} to ${hers?.join()}`).toBe(true);
    // Also when she turns on after that.
    ben.hear(from(TABLE, "Page 0"));
    ben.rest();
    expect(ben.sees("Page 0"), `from ${own.join()} to the table`).toBe(true);
  }
});

it("ends with one's own turn, and nothing that she does after that turns the board back", () => {
  for (const isAtOnce of [false, true]) {
    const ben = new Window();
    ben.follow();
    ben.hear(from(LEFT, "Page 0"));
    ben.rest();
    // The key of the face from which one looks already is no turn.
    ben.surface.turnTo(LEFT);
    ben.rest();
    expect(ben.following.whom).toBe(ADA);
    ben.surface.turnTo(RIGHT, isAtOnce);
    // She pulls the die, and that comes before the next picture.
    ben.hear(from([10, 20], "Page 0"));
    ben.pass(16);
    // The letters get sharp for where that ends.
    expect(ben.surface.ahead === undefined).toBe(isAtOnce);
    ben.rest();
    expect(ben.following.whom).toBeUndefined();
    expect(ben.turn).toEqual(RIGHT);
    ben.hear(from(TABLE, "Page 8"));
    ben.rest();
    expect([ben.turn, ben.sees("Page 0"), ben.sees("Page 8")]).toEqual([RIGHT, true, false]);
  }
});

it("ends with a push from the side, also while the board still turns", () => {
  for (const time of [16, 100, 2000]) {
    const ben = new Window();
    ben.follow();
    ben.hear(from(LEFT, "Page 0"));
    ben.pass(time);
    // Two fingers that only rest on a trackpad push by nothing.
    ben.surface.push({ ...ben.surface.view });
    ben.pass(time);
    expect(ben.following.whom).toBe(ADA);
    const { view } = ben.surface;
    const pushed: View = { ...view, y: view.y + 90 };
    ben.surface.push(pushed);
    ben.rest();
    expect(ben.following.whom).toBeUndefined();
    expect(ben.surface.view).toBe(pushed);
    expect(ben.turn).toEqual(LEFT);
  }
});

it("looks from the front at whoever doesn't say from where they look, such as an agent or an older page", () => {
  const ben = new Window();
  ben.hear(from(LEFT, "Page 0"));
  ben.follow();
  ben.rest();
  expect(ben.turn).toEqual(LEFT);
  ben.follow();
  ben.hear(from(undefined, "Page 5"), AGENT);
  ben.follow(AGENT);
  ben.rest();
  expect([ben.turn, ben.sees("Page 5")]).toEqual([FRONT, true]);
  // Ada has the same id, but she's somebody else.
  ben.hear(from(RIGHT, "Page 1"));
  ben.rest();
  expect([ben.turn, ben.sees("Page 5")]).toEqual([FRONT, true]);
});

it("goes by the window that she uses, and not by another one that only says that it's still there", () => {
  const ben = new Window();
  ben.follow();
  ben.hear(from(LEFT, "Page 0"));
  ben.rest();
  ben.hear({ does: "looks" }, ADA, "her phone");
  ben.rest();
  expect(ben.turn).toEqual(LEFT);
  // Now she takes the phone. And there, the front needs no word.
  ben.hear({ at: [1900 + 195, 300], does: "looks" }, ADA, "her phone");
  ben.rest();
  expect([ben.turn, ben.sees("Page 1")]).toEqual([FRONT, true]);
  ben.hear({ does: "looks", turn: TABLE }, ADA, "her phone");
  ben.hear({ does: "looks" }, ADA, "her phone");
  ben.rest();
  expect(ben.turn).toEqual(FRONT);
});

it("goes on into the nearest view when nobody pulls the die any more", () => {
  const pulled: Turn = [21, 30];
  // She goes away in the middle of that, or Ben lets go of her.
  for (const end of [
    (ben: Window): void => {
      ben.isAway = true;
      ben.following.refresh();
    },
    (ben: Window): void => ben.follow(),
  ]) {
    const ben = new Window();
    ben.follow();
    ben.hear(from(pulled, "Page 0"));
    ben.rest();
    expect(ben.turn).toEqual(pulled);
    expect(ben.surface.angle.isAtRest).toBe(false);
    end(ben);
    ben.rest();
    expect(ben.turn).toEqual(LEFT);
    expect(ben.surface.angle.isAtRest).toBe(true);
    // The button for the side leads to a face as well.
    ben.surface.turnTo(FRONT);
    ben.surface.angle.turnOver();
    expect(ben.surface.angle.goal).toEqual(LEFT);
  }
});

it("comes back to a face with the button for the side, also when she pulled the die and one went to the front", () => {
  const ben = new Window();
  ben.follow();
  ben.hear(from([21, 30], "Page 0"));
  ben.rest();
  ben.surface.turnTo(FRONT);
  ben.rest();
  expect(ben.following.whom).toBeUndefined();
  ben.surface.angle.turnOver();
  expect(isFace(ben.surface.angle.goal)).toBe(true);
});

it("goes no further than a board turns, whatever comes from her", () => {
  const ben = new Window();
  ben.follow();
  ben.hear(from([4000, -9000], "Page 0"));
  ben.rest();
  expect(ben.turn).toEqual(within([4000, -9000]));
  expect(Math.hypot(...ben.turn)).toBeLessThan(57);
  expect(ben.sees("Page 0")).toBe(true);
});

it("keeps up with whatever she does, in a window that changes, and is there whenever she rests", () => {
  const dice = new Dice(23);
  let [rests, turned] = [0, 0];
  for (let board = 0; board < 12; board++) {
    const ben = new Window();
    const { zoom } = ben.surface.view;
    ben.follow();
    let [turn, page]: [Turn | undefined, string] = [undefined, "Page 0"];
    for (let k = 0; k < 60; k++) {
      switch (dice.below(5)) {
        case 0:
          page = dice.pick(PAGES);
          break;
        case 1:
          turn = dice.pick([undefined, LEFT, RIGHT, TABLE]);
          break;
        case 2:
          turn = within([dice.from(-50, 50), dice.from(-50, 50)]);
          break;
        case 3:
          ben.surface.pane = { ...ben.surface.pane, wide: Math.round(dice.from(700, 1500)) };
          ben.surface.ears.wake();
          break;
        default:
          // A mouse that comes by, on its way to another page.
          ben.hear(from(turn, dice.pick(PAGES)));
      }
      ben.hear(from(turn, page));
      ben.pass(dice.pick([0, 0, 16, 60, 300, 900]));
      const where = `${board}, ${k}: ${page} from ${turn?.join()}`;
      expect(ben.following.whom, where).toBe(ADA);
      if (dice.below(3) === 0) {
        ben.rest();
        const [above, left] = turn ?? FRONT;
        const off = Math.hypot(ben.turn[0] - above, ben.turn[1] - left);
        expect(off, where).toBeLessThan(1e-9);
        expect(ben.sees(page), where).toBe(true);
        // From the front, a page is as large as ever, with a bit of room around it. From a side, more has to fit in.
        expect(ben.surface.view.zoom / zoom, where).toBeGreaterThan(turn ? 0.3 : 0.92);
        rests++;
        turned += Number(turn !== undefined);
      }
    }
  }
  expect(Math.min(turned, rests - turned)).toBeGreaterThan(20);
});

it("goes to the empty board only from the front, but to whatever is on it from everywhere", () => {
  for (const turn of [undefined, LEFT, RIGHT, TABLE]) {
    const ben = new Window();
    const { surface } = ben;
    ben.follow();
    ben.hear(from(turn, "Page 0"));
    ben.rest();
    const { view } = surface;
    // From the side, the edge of a window is as far out as this.
    const [x, y]: Point = [2700, 1200];
    ben.hear(at(turn, [x, y]));
    ben.rest();
    expect(ben.isInSight({ x, y, wide: 0, high: 0 }), `from ${turn?.join()}`).toBe(!turn);
    expect(surface.view === view, `from ${turn?.join()}`).toBe(turn !== undefined);
    const words = surface.sentences.named(NOTE.id)?.rect as Rect;
    ben.hear(at(turn, [words.x + 5, words.y + 5]));
    ben.rest();
    expect(ben.isInSight(words), `from ${turn?.join()}`).toBe(true);
    ben.hear(at(turn, [1900 + 200, 1500 + 400]));
    ben.rest();
    expect(ben.sees("Page 4"), `from ${turn?.join()}`).toBe(true);
    expect(ben.following.whom).toBe(ADA);
  }
});

it("doesn't go after a mouse that only passes the empty board, on its way to a bar or out of the window", () => {
  const ben = new Window();
  ben.follow();
  ben.hear(from(undefined, "Page 0"));
  ben.rest();
  const { view } = ben.surface;
  for (const [time, who, isThere] of [
    [200, ADA, false],
    // Somebody else has nothing to do with it.
    [200, AGENT, true],
    [320, ADA, true],
  ] as const) {
    ben.hear(from(undefined, "Page 0"));
    ben.rest();
    ben.hear(at(undefined, [2700, 1200]));
    ben.pass(time);
    ben.hear({ does: "looks" }, who);
    ben.rest();
    const isSame = ben.surface.view === view;
    expect(isSame, `${who?.name} after ${time}`).toBe(!isThere);
  }
  // What somebody has just drawn is still there, also when they do nothing any more.
  ben.hear(from(undefined, "Page 8"));
  ben.pass(100);
  ben.hear({ does: "looks" });
  ben.rest();
  expect(ben.sees("Page 8")).toBe(true);
});

it("shows the same as from the front, only from the side", () => {
  const [ben, eve] = [new Window(), new Window()];
  for (const one of [ben, eve]) {
    one.follow();
    one.hear(from(undefined, "Page 7"));
    one.rest();
  }
  ben.hear(from(LEFT, "Page 7"));
  ben.rest();
  eve.surface.turnTo(LEFT);
  eve.rest();
  expect(ben.surface.view).toEqual(eve.surface.view);
  expect(ben.sees("Page 7")).toBe(true);
});
