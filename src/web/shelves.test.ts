import { expect, it } from "vitest";
import { Shelves } from "#web/shelves";

const at = (shelves: Shelves, wide: number, high: number): readonly number[] => {
  const { piece, number } = shelves.add(wide, high);
  return [piece.u, piece.v, number];
};

it("puts pictures side by side, and begins a new shelf when one is full or too low", () => {
  const shelves = new Shelves(100, 100);
  expect(at(shelves, 60, 20)).toEqual([0, 0, 1]);
  expect(at(shelves, 40, 10)).toEqual([60, 0, 2]);
  expect(at(shelves, 10, 20)).toEqual([0, 20, 3]);
  expect(at(shelves, 10, 30)).toEqual([0, 40, 4]);
  expect(shelves.gone).toBe(0);
});

it("lets the oldest shelf go when it's full, and says which pictures that takes along", () => {
  const shelves = new Shelves(100, 60);
  for (let shelf = 0; shelf < 3; shelf++) {
    at(shelves, 50, 20);
    at(shelves, 50, 20);
  }
  expect(shelves.gone).toBe(0);
  // Back at the top. This one is higher, so it needs the room of two.
  expect(at(shelves, 50, 30)).toEqual([0, 0, 7]);
  expect(shelves.gone).toBe(5);
  expect(at(shelves, 90, 20)).toEqual([0, 30, 8]);
  expect(shelves.gone).toBe(7);
});

it("cuts off what is bigger than the whole store", () => {
  expect(new Shelves(100, 60).add(500, 80).piece).toEqual({ u: 0, v: 0, wide: 100, high: 60 });
});
