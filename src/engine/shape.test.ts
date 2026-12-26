import { expect, it } from "vitest";
import { STRIDE, packShapes } from "#engine/shape";

it("keeps every color, also the ones that a float would change", () => {
  // As a float, 0xff80807f is not a number, and its bytes don't survive a copy.
  const gray = { x: 1, y: 2, width: 3, height: 4, radius: 5, color: 0x7f8080ff };
  const list = packShapes([gray, { ...gray, x: 9 }]);
  expect(list.ints[5]).toBe(0xff80807f);
  expect([...new Uint8Array(list.ints.buffer, 5 * 4, 4)]).toEqual([0x7f, 0x80, 0x80, 0xff]);
  expect([...list.floats.subarray(0, 5)]).toEqual([1, 2, 3, 4, 5]);
  expect(list.floats[STRIDE]).toBe(9);
  expect(list.count).toBe(2);
});
