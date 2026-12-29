// What an address can say about a chart, and what it can't.
import { expect, it } from "vitest";
import { soundView } from "#chart/given";

it("takes from an address only what can be a view", () => {
  const view = { at: 60, chosen: "boats", isFront: true, window: [0, 300] };
  expect(soundView(JSON.parse(JSON.stringify(view)))).toEqual(view);
  expect(soundView({ at: 5, chosen: 3 })).toEqual({ at: 5, chosen: 3 });
  for (const wrong of [undefined, null, "at=60", 7, []]) {
    expect(soundView(wrong)).toEqual({});
  }
  expect(
    soundView({ at: "noon", chosen: {}, isFront: "yes", window: [300, 0], other: true }),
  ).toEqual({});
  expect(soundView({ at: Number.NaN, window: [0, Number.POSITIVE_INFINITY] })).toEqual({});
  expect(soundView({ window: [0] })).toEqual({});
});
