// From right above, only the color of a roof says how high something is. So it has to be told apart, in every look and by day and at night.
import { readdirSync } from "node:fs";
import { expect, it } from "vitest";
import { airOf, colorsOf, roofOf } from "#scene/glass";
import { apart, ENOUGH } from "#skin/apart";
import { contrast, seen } from "#skin/fixture";
import { bones, inDark, inLight, type Skin } from "#skin/index";
import { mixColor, seenOf } from "#skin/mix";
import { lookOf } from "#skin/skin";

const GARDEN = await Promise.all(
  readdirSync("garden")
    .filter((file) => file.endsWith(".ts"))
    .map(async (file) => {
      const { default: look } = (await import(`../../garden/${file.slice(0, -3)}.ts`)) as {
        readonly default: Skin;
      };
      return look;
    }),
);
const LOOKS = [bones, ...GARDEN].flatMap((skin) => [
  [`${skin.name} by day`, inLight(skin).paper] as const,
  [`${skin.name} at night`, inDark(skin).paper] as const,
]);

it.each(LOOKS)("shows how high something is by its roof alone, in %s", (_, paper) => {
  const [air, kinds] = [airOf(paper), Object.keys(paper.things ?? { rest: 0 })];
  const roofs = (ink: number, lit = 1): readonly number[] =>
    [0, 1 / 8, 1 / 4, 1 / 2, 1].map((high) => roofOf(air, { ink, high, lit }));
  for (const [kind, ink] of colorsOf(paper, kinds)) {
    const all = roofs(ink);
    const steps = all.slice(1).map((roof, k) => apart(all[k] ?? 0, roof).seen);
    // Twice as high is always a step that one can see, and nobody has to look twice at the highest one and the half of it.
    const [first = 0, second = 0, third = 0, last = 0] = steps;
    expect(Math.min(first, second), `${kind}: ${steps.join()}`).toBeGreaterThan(3);
    expect(third, kind).toBeGreaterThan(6.5);
    expect(last, kind).toBeGreaterThan(ENOUGH.seen * 0.97);
    // It goes evenly: twice as much of the way is about twice as far for the eye.
    expect(last / third, kind).toBeGreaterThan(1.8);
    expect(last / third, kind).toBeLessThan(2.2);
    // The highest one has the color of its kind, and one that somebody doesn't point at is paler.
    expect(apart(all[4] ?? 0, ink).seen, kind).toBeLessThan(0.5);
    const [lit, pale] = [all[4] ?? 0, roofs(ink, 0.4)[4] ?? 0];
    expect(apart(paper.ground, pale).seen).toBeLessThan(apart(paper.ground, lit).seen);
  }
});

const DRESSED = GARDEN.filter(({ paper }) => paper.things).flatMap((skin) => [
  [`${skin.name} by day`, inLight(skin)] as const,
  [`${skin.name} at night`, inDark(skin)] as const,
]);
it.each(DRESSED)("lets everybody read a name on any roof, in %s", (_, skin) => {
  const { paper } = skin;
  const { alarm, ground } = airOf(paper);
  const { states } = lookOf(skin, seen({ kind: "button", many: true, placed: true }));
  const { rest, on, hover = rest, press = rest } = states ?? {};
  const colors = [...colorsOf(paper, Object.keys(paper.things ?? {})).values(), alarm];
  const roofs = colors.flatMap((ink) =>
    [0, 0.25, 0.5, 0.75, 1].map((high) => roofOf({ ground }, { ink, high, lit: 1 })),
  );
  for (const [name, state] of Object.entries({ rest, on, hover, press })) {
    const { fill, ink } = state ?? { fill: 0, ink: 0 };
    const own = typeof fill === "number" ? fill : fill.from;
    const worst = roofs.map((roof) => contrast(ink, mixColor(roof, own | 0xff, seenOf(own) / 255)));
    expect(Math.min(...worst), name).toBeGreaterThan(4.5);
  }
});
