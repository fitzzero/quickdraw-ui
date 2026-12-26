import { expect, it } from "vitest";
import { sitsAt } from "#bones/place";
import { type Place, PLACES } from "#bones/tree";

it("says what each place means across and down", () => {
  const say = (place: Place): string => `${place}: ${sitsAt(place, 0)}, ${sitsAt(place, 1)}`;
  expect(PLACES.map(say)).toEqual([
    "middle: middle, middle",
    "left: start, fill",
    "right: end, fill",
    "top: fill, start",
    "bottom: fill, end",
    "top left: start, start",
    "top middle: middle, start",
    "top right: end, start",
    "left middle: start, middle",
    "right middle: end, middle",
    "bottom left: start, end",
    "bottom middle: middle, end",
    "bottom right: end, end",
  ]);
  expect(sitsAt(undefined, 0)).toBe("fill");
});
