// Charts with made-up numbers for the tests of this folder. They're the same each time.
import type { ChartOptions, Lane } from "#chart/given";
import type { Series } from "#chart/series";

/** From 0 to 1, and each time in the same order. */
export function diceWith(seed: number): () => number {
  let at = seed;
  return () => {
    at = (at * 16_807 + 11) % 2_147_483_647;
    return at / 2_147_483_647;
  };
}
const COUNT = 289;
/** Some waves on some noise. */
export function seriesWith(dice: () => number, count = COUNT): Series {
  const [base, high, long, shift] = [dice() * 3, dice() * 6, 9 + dice() * 30, dice() * 9];
  return Array.from({ length: count }, (_, k) =>
    Math.max(0, base + high * Math.sin(k / long + shift) + (dice() - 0.5) * 0.6),
  );
}
export const addedUp = (all: readonly Series[]): Series =>
  (all[0] ?? []).map((_, k) => {
    const values = all.map((of) => of[k] ?? null);
    return values.includes(null)
      ? null
      : values.reduce<number>((sum, value) => sum + (value ?? 0), 0);
  });
export function lanesWith(count: number, dice: () => number, name = "lane"): readonly Lane[] {
  return Array.from({ length: count }, (_, n) => ({
    ...{ id: `${name}-${n}`, name: `${name} ${n}`, of: seriesWith(dice) },
  }));
}
/** A day in steps of five minutes. */
export const givenOf = (
  lanes: readonly Lane[],
  more: Partial<ChartOptions> = {},
): ChartOptions => ({
  ...{ says: "Power of a day", most: 40, unit: "kW", from: 0, step: 300, lanes },
  ...more,
});
