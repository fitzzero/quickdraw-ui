// The light around a hand: when it comes, when it goes, and that it costs nothing in between.
import { expect, it } from "vitest";
import { Glow } from "#web/board/glow";

const FRAME = 1000 / 60;
/** Lets time pass until it rests, and says how strong it was in each picture. */
function until(glow: Glow, hand?: readonly [number, number]): readonly number[] {
  const seen: number[] = [];
  for (let isMoving = true; isMoving && seen.length < 200; ) {
    isMoving = glow.step(hand, FRAME);
    seen.push(glow.share);
  }
  return seen;
}

it("comes softly where the hand is, and goes softly where it was last", () => {
  const glow = new Glow();
  const coming = until(glow, [40, 60]);
  expect(coming).toEqual([...coming].sort((one, other) => one - other));
  expect(coming[0]).toBeLessThan(0.3);
  expect(coming.at(-1)).toBe(1);
  // It stays with the hand, and nothing is left to do while that one holds still.
  expect(glow.step([90, 60], FRAME)).toBe(false);
  expect(glow.at).toEqual([90, 60]);
  const going = until(glow);
  expect(going[0]).toBeGreaterThan(0.8);
  expect(going.at(-1)).toBe(0);
  expect(glow.at).toEqual([90, 60]);
  // Both are over before one waits for them.
  expect(Math.max(coming.length, going.length) * FRAME).toBeLessThan(700);
});

it("does nothing while nobody draws, and is there at once for whoever wants nothing to move", () => {
  const glow = new Glow();
  expect([glow.step(undefined, FRAME), glow.share]).toEqual([false, 0]);
  expect([glow.step([1, 2], Number.POSITIVE_INFINITY), glow.share]).toEqual([false, 1]);
  expect([glow.step(undefined, Number.POSITIVE_INFINITY), glow.share]).toEqual([false, 0]);
});
