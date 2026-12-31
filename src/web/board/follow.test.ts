// Ben follows Ada: he sees what she looks at, and from the same side. Time only passes with each picture here.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MEANS, widths } from "#board/fixture";
import { cornersOf } from "#board/keep";
import { holds } from "#board/rect";
import { Dice } from "#board/robot";
import { FRONT, isFace, type Turn, TURNS, within } from "#board/turn";
import { clearIn, type View } from "#board/view";
import { alone, type Hand, type Who } from "#board/wire";
import { Following } from "#web/board/follow";
import { look } from "#web/board/look";
import { rectOn, type Sheet } from "#web/board/sheets";
import { Surface } from "#web/board/surface";
import { Teller } from "#web/board/teller";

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

class Window {
  readonly surface: Surface;
  readonly following: Following;
  /** Whether Ada is here right now. */
  isAway = false;
  /** So many pictures it has painted. */
  pictures = 0;
  private readonly press: typeof press;
  private isAwake = false;

  constructor() {
    const wire = alone({ n: 0, text: TEXT, beside: { places: PLACES } });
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
        this.following.step();
        const passed = isStill ? Number.POSITIVE_INFINITY : 16;
        // In the order of `Stage`.
        const moves = [this.surface.move(passed), this.surface.angle.step(passed)];
        this.isAwake ||= moves.includes(true);
      }
    }
  }
  /** Longer than any flight, and than it takes until the view goes after somebody. Then nothing runs any more. */
  rest(): void {
    this.pass(4000);
    const { pictures } = this;
    this.pass(200);
    expect(this.pictures).toBe(pictures);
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
    const { surface } = this;
    const room = clearIn(surface.pane);
    const corners = cornersOf(rectOn(surface.sheetNamed(page) as Sheet));
    return corners.every((at) => holds(room, surface.seen(at), 0.5));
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
  const ben = new Window();
  ben.hear(from(undefined, "Page 4"));
  ben.follow();
  ben.rest();
  const { view } = ben.surface;
  for (const turn of [LEFT, TABLE, RIGHT, undefined]) {
    ben.hear(from(turn, "Page 4"));
    for (let time = 0; time < 500; time += 16) {
      ben.pass(16);
      expect(ben.sees("Page 4"), `on the way to ${turn?.join()}`).toBe(true);
    }
    ben.rest();
    expect(ben.turn).toEqual(turn ?? FRONT);
  }
  expect(ben.surface.view).toBe(view);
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

it("goes no further than a board turns, whatever comes from her", () => {
  const ben = new Window();
  ben.follow();
  ben.hear(from([4000, -9000], "Page 0"));
  ben.rest();
  expect(ben.turn).toEqual(within([4000, -9000]));
  expect(Math.hypot(...ben.turn)).toBeLessThan(57);
  expect(ben.sees("Page 0")).toBe(true);
});

it("keeps up with whatever she does, in a window that changes, until she rests", () => {
  const dice = new Dice(23);
  let turned = 0;
  for (let board = 0; board < 12; board++) {
    const ben = new Window();
    ben.follow();
    let [turn, page]: [Turn | undefined, string] = [undefined, "Page 0"];
    for (let k = 0; k < 40; k++) {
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
      ben.pass(dice.pick([0, 16, 60, 300, 900]));
      expect(ben.following.whom, `${board}, ${k}`).toBe(ADA);
    }
    ben.rest();
    const where = `${board}: ${page} from ${turn?.join()}`;
    expect(ben.turn, where).toEqual(turn ?? FRONT);
    expect(ben.sees(page), where).toBe(true);
    turned += isFace(ben.turn) && ben.turn[0] === 0 ? 0 : 1;
  }
  expect(turned).toBeGreaterThan(5);
});

it("tells the others from which side one looks, and nothing about the front", () => {
  const { surface } = new Window();
  const said: Hand[] = [];
  const wire = { ...alone(), hand: (hand: Hand) => void said.push(hand) };
  const [field, board] = [{ tells: undefined }, { addEventListener: () => {} }];
  const { signal } = new AbortController();
  const teller = new Teller(wire, surface, field as never, board as never, signal);
  for (const [turn, isAtOnce] of [
    [FRONT],
    [LEFT],
    [[10.26, -3], true],
    [TABLE],
    [FRONT],
  ] as const) {
    surface.turnTo(turn, isAtOnce);
    teller.stir();
    vi.advanceTimersByTime(60);
  }
  // While it still turns, that's already where it's going to end.
  expect(said).toEqual([
    { does: "looks" },
    { does: "looks", turn: LEFT },
    { does: "looks", turn: [10.3, -3] },
    { does: "looks", turn: TABLE },
    { does: "looks" },
  ]);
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
