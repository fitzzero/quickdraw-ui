// The colors by which one thing is told from another. Nobody changes one of them by eye: whoever sees all colors can't see what
// somebody with red-green color blindness doesn't.
import { readdirSync } from "node:fs";
import { expect, it } from "vitest";
import { apart, ENOUGH } from "#skin/apart";
import { bones } from "#skin/bones";
import { labOf, lightOf } from "#skin/lab";
import type { Color, Paper, Skin } from "#skin/skin";
import { alarmOf, inOrder, shadesOf } from "#skin/shades";

const LOOKS = await Promise.all(
  readdirSync("garden")
    .filter((file) => file.endsWith(".ts"))
    .map(async (file) => {
      const name = file.replace(".ts", "");
      const { default: look } = (await import(`../../garden/${name}.ts`)) as { default: Skin };
      return [name, look] as const;
    }),
);
const SIDES = LOOKS.flatMap(([name, { paper, dark }]): (readonly [string, Paper])[] => [
  [`${name} by day`, paper],
  ...(dark ? [[`${name} at night`, dark.paper] as const] : []),
]);
const WITH_THINGS = SIDES.filter(([, { things }]) => things !== undefined);
const lightness = (color: Color): number => labOf(lightOf(color))[0];
/** How much lighter the lighter one of two is, as everybody measures it on the web. */
function contrast(one: Color, other: Color): number {
  const [a = 0, b = 0] = [one, other]
    .map(lightOf)
    .map(([red, green, blue]) => 0.2126 * red + 0.7152 * green + 0.0722 * blue + 0.05)
    .sort((x, y) => y - x);
  return a / b;
}

it("measures as others do who calculate such colors", () => {
  // Black and white are the whole way apart, and red and green are close for whoever can't tell them apart.
  expect(apart(0xff, 0xffffffff).seen).toBeCloseTo(100, 1);
  const redAndGreen = apart(0xc0392bff, 0x4f7a28ff);
  expect(redAndGreen.seen).toBeCloseTo(23.4, 1);
  expect(redAndGreen.blind).toBeCloseTo(2.9, 1);
  expect(apart(0x6f9dffff, 0x6f9dffff)).toEqual({ seen: 0, blind: 0 });
});

it("has looks with such colors, for the day and for the night", () => {
  expect(WITH_THINGS.map(([name]) => name)).toEqual(
    expect.arrayContaining(["night by day", "night at night", "office by day", "office at night"]),
  );
});

it.each(WITH_THINGS)("lets everybody tell the colors of %s apart", (_, paper) => {
  const all = Object.entries({ ...paper.things, alarm: alarmOf(paper) });
  const close = all.flatMap(([name, color], k) =>
    all.slice(k + 1).flatMap(([other, far]) => {
      const { seen, blind } = apart(color, far);
      const isFine = seen >= ENOUGH.seen && blind >= ENOUGH.blind;
      return isFine ? [] : [`${name} and ${other}: ${seen.toFixed(1)}, ${blind.toFixed(1)}`];
    }),
  );
  expect(close).toEqual([]);
  // And each of them can be seen on the page. Whoever sees a mark needs 3 to 1 for that.
  const pale = all.filter(([, color]) => contrast(color, paper.ground) < 3);
  expect(pale.map(([name]) => name)).toEqual([]);
});

const ALL = [...SIDES, ["the bones", bones.paper] as const];
it.each(ALL)("goes by even steps from the first to the last in %s", (_, paper) => {
  const all = inOrder(paper, 7).map(lightness);
  const steps = all.slice(1).map((one, k) => one - (all[k] ?? 0));
  const usual = ((all.at(-1) ?? 0) - (all[0] ?? 0)) / steps.length;
  // Nobody takes one for the next.
  expect(Math.abs(usual)).toBeGreaterThan(0.04);
  for (const step of steps) {
    expect(Math.abs(step - usual)).toBeLessThan(Math.abs(usual) * 0.25);
  }
});

it.each(ALL)(
  "lets the nearest one stand out most in %s, and one still sees the last",
  (_, paper) => {
    const kinds = Object.values(paper.things ?? { ink: paper.ink });
    for (const all of [inOrder(paper, 7), ...kinds.map((one) => shadesOf(one, 5, paper))]) {
      const seen = all.map((color) => contrast(color, paper.ground));
      expect(seen).toEqual([...seen].sort((one, other) => other - one));
      expect(seen.at(-1)).toBeGreaterThan(3);
    }
  },
);
