// What the others hear of one's mouse, and of the side from which one looks. Time only passes here when somebody asks.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MEANS, widths } from "#board/fixture";
import { center, end, type Point, type Rect } from "#board/rect";
import { Dice } from "#board/robot";
import { FRONT, type Turn, TURNS } from "#board/turn";
import { alone, type Hand } from "#board/wire";
import { MOUSE } from "#web/board/aim";
import { showBelow } from "#web/board/does";
import { find } from "#web/board/find";
import { surfaceWith } from "#web/board/fixture";
import { faceOf, type High } from "#web/board/lifted";
import { measureOf } from "#web/board/paint";
import type { Desk } from "#web/board/press";
import { seenRect } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";
import { Teller } from "#web/board/teller";
import { boxSeen, type BoxSeen, pointSeen } from "#web/board/where-seen";

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("window", globalThis);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

/** What a hand says of whatever is below it. */
const BELOW = ["hovered", "isByName", "sign", "turning"] as const;
/** Whoever looks at this board. It begins a bit further down in their window. */
class Ada {
  readonly said: Hand[] = [];
  readonly surface: Surface;
  private readonly teller: Teller;
  private readonly hears = new Map<string, (event: object) => void>();

  constructor(surface: Surface) {
    this.surface = surface;
    const wire = { ...alone(), hand: (hand: Hand) => void this.said.push(hand) };
    const canvas = {
      addEventListener: (name: string, then: () => void) => void this.hears.set(name, then),
      getBoundingClientRect: () => ({ left: 30, top: 50 }),
    };
    const { signal } = new AbortController();
    const [field, own] = [{ tells: undefined }, canvas] as unknown as [never, never];
    this.teller = new Teller(wire, surface, field, own, signal);
  }
  /** Her mouse goes to this point of the window, and it's on this there, as her hand says. */
  move([x, y]: Point, on: Partial<Pick<Surface, (typeof BELOW)[number]>> = {}): void {
    const nothing = { hovered: undefined, isByName: false, sign: undefined, turning: undefined };
    Object.assign(this.surface, nothing, on);
    const event = { pointerId: 1, pointerType: "mouse", clientX: x + 30, clientY: y + 50 };
    this.hears.get("pointermove")?.(event);
  }
  /** What they have heard last, as soon as there was time for it. */
  get now(): Hand | undefined {
    this.teller.stir();
    vi.advanceTimersByTime(60);
    return this.said.at(-1);
  }
}

/** What a hand has to know of the letters to find the names. */
const deskOf = (surface: Surface): Desk => {
  const looks = { skin: MEANS.skin, wideOf: widths };
  return { measure: () => measureOf(looks, surface.view.zoom) } as unknown as Desk;
};
const TEXT = `Base: 300 x 300
  Go: button "Go"
Tip: 300 x 300, 400 in front of Base
  In: 90 high
Deep: 300 x 300, 300 behind Base
  In: 90 high
Map: 300 x 300, turned 40 left
  In: 200 x 120, turned 30 right
    Go: button "Go"

Tip.In -> Base: closes
Tip -> Base: goes back
`;
const PLACES = { Base: [0, 0], Tip: [400, 0], Deep: [800, 0], Map: [1200, 0] } as const;

it("says where the mouse is on whatever it's on: a box however high, a name, a sentence or an arrow", () => {
  const notes = [{ id: "one", says: "1 Out here", at: [100, 500] }] as const;
  const ada = new Ada(surfaceWith(TEXT, PLACES, notes));
  const { surface } = ada;
  const dice = new Dice(47);
  for (const turn of TURNS) {
    surface.view = { x: 550, y: 150, zoom: 0.6 };
    surface.turnTo(turn, true);
    /** Somewhere in this part of the board, on something that is so high. */
    const isRight = (
      { x, y, wide, high }: Rect,
      height: High,
      on: Parameters<Ada["move"]>[1] = {},
    ): void => {
      for (let k = 0; k < 20; k++) {
        const point: Point = [x + dice.from(0, wide), y + dice.from(0, high)];
        ada.move(surface.seen(point, height), on);
        const [toX, toY] = ada.now?.at ?? [Infinity, Infinity];
        const where = `${JSON.stringify(on)} at ${point.join()} from ${turn.join()}`;
        expect(Math.hypot(toX - point[0], toY - point[1]), where).toBeLessThan(0.2);
      }
    };
    const flat = ["Base", "Base.Go", "Tip", "Tip.In", "Deep", "Deep.In"];
    for (const path of [...flat, "Map", "Map.In", "Map.In.Go"]) {
      const rect = seenRect(surface, path) as Rect;
      const [height, edge] = [faceOf(surface, path), { ...rect, y: rect.y - 8, high: 16 }];
      // On a box that stands turned, each point has another height.
      expect(typeof height === "number", path).toBe(flat.includes(path));
      expect(Math.abs(Number(height)) > 250, path).toBe(/^(Tip|Deep)/.test(path));
      isRight(rect, height, { hovered: path });
      isRight(edge, height, { sign: path });
      const turning = { path, to: "empty" };
      if (path.includes(".")) {
        isRight(edge, height, { turning });
      } else {
        // The name of a page stands above it on the board, and beside that the words for its states.
        const above = { ...rect, y: rect.y - 26, high: 20 };
        isRight(above, 0, { hovered: path, isByName: true });
        isRight(above, 0, { turning });
      }
    }
    const beside = { x: 100, y: 500, wide: 60, high: 20 };
    for (const hovered of ['"one', "Tip.In -> Base", "Tip -> Base", undefined]) {
      isRight(beside, 0, { hovered });
    }
  }
});

/** A few pixels to both sides of the left and the right edge of a page, not far from its upper corners. */
function besideEdges(surface: Surface, page: string): readonly Point[] {
  const [one, two, three, four] = (boxSeen(surface, page) as BoxSeen).corners as Point[];
  const edges = [[one, four] as [Point, Point], [two, three] as [Point, Point]];
  return edges.flatMap(([[x, y], [toX, toY]]) =>
    Array.from({ length: 17 }, (_, k): Point => [x + (toX - x) * 0.3 + k - 8, y + (toY - y) * 0.3]),
  );
}
it("says where the mouse is also on the thin side of a box that stands turned", () => {
  let sides = 0;
  for (let degrees = -165; degrees < 180; degrees += 15) {
    const words = `turned ${Math.abs(degrees)} ${degrees < 0 ? "right" : "left"}`;
    // What they hear is rounded to a tenth, and still has to be on that page.
    const places = { Map: [400.04, 50] } as const;
    const ada = new Ada(surfaceWith(`Map: 500 x 700, ${words}\n  In: 200 x 120\n`, places));
    const { surface } = ada;
    // From the front, it lies flat. There, a hand can also mean something that is a bit beside it.
    surface.view = { x: 640, y: 420, zoom: 1 };
    ada.move(surface.seen([395, 300]), { hovered: "Map" });
    expect(ada.now?.at).toEqual([395, 300]);
    for (const turn of TURNS.slice(1)) {
      surface.view = { x: 640, y: 420, zoom: 0.7 };
      surface.turnTo(turn, true);
      for (const at of besideEdges(surface, "Map")) {
        showBelow(find(at, MOUSE, surface, deskOf(surface)), surface);
        const { hovered, isByName } = surface;
        if (hovered !== undefined && !isByName) {
          ada.move(at, { hovered });
          const [toX, toY] = pointSeen(surface, ada.now?.at ?? [Infinity, Infinity]);
          const where = `${at.join()} on ${words}, from ${turn.join()}`;
          // They see it at the edge of its face. So it's only as far away as the side is thick.
          expect(Math.hypot(toX - at[0], toY - at[1]), where).toBeLessThan(20);
          const [onX] = surface.pointAt(at, faceOf(surface, hovered));
          sides += +(onX < 400 || onX > 900);
        }
      }
    }
  }
  // There, the level of its face is already beside the page.
  expect(sides).toBeGreaterThan(100);
});

it("hears from a hand whether it's on a page or on its name, wherever that page is", () => {
  const surface = surfaceWith(TEXT, PLACES);
  const desk = deskOf(surface);
  // On a table, a page that floats hides its own name.
  for (const turn of TURNS.slice(0, 3)) {
    surface.view = { x: 550, y: 150, zoom: 0.6 };
    surface.turnTo(turn, true);
    for (const page of Object.keys(PLACES)) {
      const { x, y } = seenRect(surface, page) as Rect;
      for (const [on, height, isByName] of [
        [[x + 10, y - 12], 0, true],
        [[x + 150, y + 200], faceOf(surface, page), false],
      ] as const) {
        showBelow(find(surface.seen(on, height), MOUSE, surface, desk), surface);
        const found = [surface.hovered, surface.isByName];
        expect(found, `${page} from ${turn.join()}`).toEqual([page, isByName]);
      }
    }
  }
});

it("points at nothing once the board has turned below a mouse that nobody moves", () => {
  const ada = new Ada(surfaceWith(TEXT, PLACES));
  const { surface } = ada;
  const { x, y, wide, high } = seenRect(surface, "Base.Go") as Rect;
  const on: Point = [center({ x, y, wide, high }, 0), end({ x, y, wide, high }, 1) - 2];
  ada.move(surface.seen(on), { hovered: "Base.Go" });
  expect(ada.now?.at).toBeDefined();
  const [, LEFT = FRONT] = TURNS;
  for (const [turn, isAtOnce] of [
    [LEFT, true],
    [FRONT, false],
  ] as const) {
    surface.turnTo(turn, isAtOnce);
    expect(ada.now?.at, `from ${turn.join()}`).toBeUndefined();
    ada.move([500, 300]);
    expect(ada.now?.at, `from ${turn.join()}`).toBeDefined();
  }
});

it("tells the others from which side one looks, and nothing about the front", () => {
  const ada = new Ada(surfaceWith(TEXT, PLACES));
  const [, LEFT, , TABLE] = TURNS as readonly [Turn, Turn, Turn, Turn];
  for (const [turn, isAtOnce] of [
    [FRONT],
    [LEFT],
    [[10.26, -3], true],
    [TABLE],
    [FRONT],
  ] as const) {
    ada.surface.turnTo(turn, isAtOnce);
    expect(ada.now).toBe(ada.said.at(-1));
  }
  // While it still turns, that's already where it's going to end.
  expect(ada.said).toEqual([
    { does: "looks" },
    { does: "looks", turn: LEFT },
    { does: "looks", turn: [10.3, -3] },
    { does: "looks", turn: TABLE },
    { does: "looks" },
  ]);
});
