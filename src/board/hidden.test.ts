// When a turned box is drawn among all that lies flat, and among others that are turned.
import { expect, it } from "vitest";
import { type Eye, type Flat, type Group, placesAmong, type Solid } from "#board/hidden";
import { standing } from "#board/turn";

/** From where one looks: from the left, from the right, and as if the board lay on a table. */
const LEFT: Eye = [-1000, -900, 1300];
const RIGHT: Eye = [1400, -900, 1300];
const TABLE: Eye = [200, 1700, 1000];
/** Something flat, 200 high from top to bottom, that goes from here to there and stands so high. */
const slab = (x: number, wide: number, low: number, high: number, y = 0): Flat => ({
  rect: { x, y, wide, high: 200 },
  ...{ low, high, by: 1 },
});
/** All of them lie on a page that is everywhere. */
const page = (...all: readonly Flat[]): readonly Group[] => [
  {
    around: { ...slab(-1e5, 2e5, 0, 8, -1e5), rect: { x: -1e5, y: -1e5, wide: 2e5, high: 2e5 } },
    all: () => all,
  },
];
/** A box of 200 x 200 on the board that is turned by so many degrees. */
function turned(x: number, degrees: number, y = 0): Solid {
  const out = 100 * Math.abs(Math.sin((degrees * Math.PI) / 180));
  const tilt = { middle: x + 100, foot: out, thick: 8, degrees };
  const corners = [x, x + 200].flatMap((from) =>
    [0, 8].flatMap((height) => {
      const [toX, up] = standing(tilt, 1, from, height);
      return [y, y + 200].map((down) => [toX, down, up] as const);
    }),
  );
  return { rect: { x, y, wide: 200, high: 200 }, corners, low: 0, high: Math.ceil(out * 2 + 8) };
}
const only = (one: Solid, others: readonly Flat[], eye: Eye): number =>
  placesAmong([one], page(...others), eye)[0]?.key ?? Number.NaN;

it("comes after all that is lower than its higher edge, as long as nothing is in front of it", () => {
  const own = turned(0, 30);
  expect(own.high).toBe(108);
  for (const eye of [LEFT, RIGHT, TABLE] as const) {
    const key = only(own, [], eye);
    // After the faces that are as high and what stands on their edges, and before the sides of whatever stands on those.
    expect(key).toBeGreaterThan(108 * 2 + 0.5);
    expect(key).toBeLessThan(108 * 2 + 1);
    // What it lies on, something beside it and something far above it change nothing.
    const others = [slab(-50, 400, -8, 0), slab(210, 200, 0, 60), slab(0, 200, 150, 158)];
    expect(only(own, others, eye)).toBe(key);
  }
});

it("comes before something lower that hides its lower edge, but only from the side where that is in front", () => {
  // Its left edge is down, and right beside that something floats as high as its middle.
  const [own, beside] = [turned(0, 40), slab(-205, 200, 60, 68)];
  expect(only(own, [beside], LEFT)).toBeLessThan(60 * 2 + 1);
  expect(only(own, [beside], LEFT)).toBeGreaterThan(60 * 2);
  expect(only(own, [beside], RIGHT)).toBeGreaterThan(own.high * 2);
  // The other way around, it's its higher edge, and nothing there is in front of that.
  expect(only(turned(0, -40), [beside], LEFT)).toBeGreaterThan(own.high * 2);
  // Whoever looks at a table sees what is further down in front.
  const below = slab(0, 200, 60, 68, 205);
  expect(only(own, [below], TABLE)).toBeLessThan(60 * 2 + 1);
  expect(only(own, [slab(0, 200, 60, 68, -205)], TABLE)).toBeGreaterThan(own.high * 2);
});

it("takes the place where the least comes out wrong when nothing is right for all of them", () => {
  // From the left, the small one hides a bit of the lower edge. But the higher edge hides much of the large one.
  const own = turned(0, 40);
  const [small, large] = [slab(-205, 200, 60, 68), slab(205, 900, 70, 100)];
  const narrow = { ...small, rect: { ...small.rect, high: 5 } };
  expect(only(own, [small], LEFT)).toBeLessThan(60 * 2 + 1);
  expect(only(own, [narrow, large], LEFT)).toBeGreaterThan(100 * 2);
});

it("draws the nearer one of two turned boxes later, whatever their numbers are, and whichever is higher", () => {
  const [one, two] = [turned(0, 40), turned(205, 40)];
  const orderOf = (all: readonly Solid[], eye: Eye): readonly number[] =>
    placesAmong(all, [], eye).map(({ nth }) => nth);
  // The higher edge of the left one hides the lower edge of the right one.
  expect(orderOf([one, two], LEFT)).toEqual([1, 0]);
  expect(orderOf([two, one], LEFT)).toEqual([0, 1]);
  // Also when the one behind goes higher itself. Then it comes earlier than it would alone.
  const higher = { ...two, high: 400 };
  const places = placesAmong([one, higher], [], LEFT);
  expect(places.map(({ nth }) => nth)).toEqual([1, 0]);
  expect(places[0]?.key).toBe(places[1]?.key);
  // Three that go from left to right come from the furthest one on, also when they stand in another order.
  const three = [turned(205, 40), turned(410, 40), turned(0, 40)];
  expect(orderOf(three, LEFT)).toEqual([1, 0, 2]);
});

it("counts something that has gone past the eye as right below it", () => {
  const own = turned(0, 40);
  expect(Number.isFinite(only(own, [slab(-205, 200, 60, 5000)], LEFT))).toBe(true);
});

it("asks for what is on a page only when that page is near", () => {
  const asked: string[] = [];
  const group = (name: string, x: number): Group => ({
    around: slab(x, 300, 0, 40),
    all: () => {
      asked.push(name);
      return [slab(x, 300, 60, 68)];
    },
  });
  // From the left, that edge comes over the page to its right, and over nothing else.
  placesAmong(
    [turned(0, 60)],
    [group("far left", -900), group("right", 205), group("far", 900)],
    LEFT,
  );
  expect(asked).toEqual(["right"]);
});

it("takes no longer for thousands of them, also when all of them are at the same place", () => {
  const from = performance.now();
  for (const placeOf of [(k: number) => k * 210, (k: number) => k % 3]) {
    const all = Array.from({ length: 2000 }, (_, k) => turned(placeOf(k), 30 + (k % 9)));
    const others = Array.from({ length: 2000 }, (_, k) => slab(placeOf(k), 200, k % 50, 60));
    expect(placesAmong(all, page(...others), LEFT)).toHaveLength(2000);
  }
  expect(performance.now() - from).toBeLessThan(3000);
});
