import { expect, it } from "vitest";
import { Shelves, type Sort } from "#web/shelves";

const at = (shelves: Shelves, wide: number, high: number, sort?: Sort): readonly number[] => {
  const { piece, number } = shelves.add(wide, high, sort);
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

it("has a shelf for words and one for faces, however often the two take turns", () => {
  const shelves = new Shelves(100, 100);
  expect(at(shelves, 40, 40, "faces")).toEqual([0, 0, 1]);
  expect(at(shelves, 30, 20)).toEqual([0, 40, 2]);
  expect(at(shelves, 40, 40, "faces")).toEqual([40, 0, 3]);
  expect(at(shelves, 30, 20)).toEqual([30, 40, 4]);
  // The first one is full, and there's room below the other.
  expect(at(shelves, 40, 40, "faces")).toEqual([0, 60, 5]);
  expect(at(shelves, 30, 20)).toEqual([60, 40, 6]);
  expect(shelves.gone).toBe(0);
});

it("begins another shelf when the open one had to go", () => {
  const shelves = new Shelves(100, 60);
  at(shelves, 40, 20, "faces");
  at(shelves, 90, 20);
  at(shelves, 90, 20);
  at(shelves, 40, 20, "faces");
  // The words need room, and the oldest shelf is the one of the faces, although the last one there is newer than all words.
  expect(at(shelves, 90, 20)).toEqual([0, 0, 5]);
  expect(shelves.gone).toBe(5);
  expect(at(shelves, 40, 20, "faces")).toEqual([0, 20, 6]);
  // That took the place of older words. Whatever went before stays gone.
  expect(shelves.gone).toBe(5);
});

it("never gives a place away that a picture still has, whatever comes", () => {
  let state = 7;
  const upTo = (most: number): number => {
    state = (state * 16_807) % 2_147_483_647;
    return 1 + (state % most);
  };
  const shelves = new Shelves(400, 300);
  let there: {
    readonly u: number;
    readonly v: number;
    readonly wide: number;
    readonly high: number;
    readonly number: number;
  }[] = [];
  for (let k = 0; k < 3000; k++) {
    const isFace = upTo(3) === 1;
    const { piece, number } = shelves.add(
      upTo(90),
      isFace ? 30 + upTo(20) : 8 + upTo(12),
      isFace ? "faces" : "words",
    );
    there = there.filter((one) => one.number >= shelves.gone);
    const { u, v, wide, high } = piece;
    const hit = there.find(
      (one) => u < one.u + one.wide && one.u < u + wide && v < one.v + one.high && one.v < v + high,
    );
    expect(hit, `picture ${number}`).toBeUndefined();
    expect(u + wide <= 400 && v + high <= 300).toBe(true);
    there.push({ ...piece, number });
  }
  expect(shelves.gone).toBeGreaterThan(2000);
});
