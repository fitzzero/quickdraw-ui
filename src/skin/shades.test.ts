// Which colors a chart gets, from a look that says something about it and from one that doesn't.
import { expect, it } from "vitest";
import { bones } from "#skin/bones";
import { colorOf, labOf, lightOf } from "#skin/lab";
import { inksFor, inOrder, shadesOf, sumOf } from "#skin/shades";
import type { Color, Paper } from "#skin/skin";

const paper: Paper = {
  ...bones.paper,
  ground: 0x11111aff,
  things: { crane: 0x7f9fffff, boat: 0x25b5a5ff, rest: 0x767a90ff },
};
const light = (color: Color): number => labOf(lightOf(color))[0];

it("goes to the numbers of a color and back again", () => {
  for (const color of [0x000000ff, 0xffffffff, 0x7f9fffff, 0xb24fd2ff, 0xffa35eff, 0x01020380]) {
    expect(colorOf(labOf(lightOf(color)), color & 255)).toBe(color);
  }
  // Where a screen can't show a color that strong, it's as strong as it can be, and just as light.
  const far = colorOf([0.7, 0.3, 0]);
  expect(light(far)).toBeCloseTo(0.7, 1);
});

it("gives each kind of things its own color, and parts of one kind shades of that", () => {
  expect(inksFor(paper, ["crane", "boat"])).toEqual([0x7f9fffff, 0x25b5a5ff]);
  const [first, second, boat, third] = inksFor(paper, ["crane", "crane", "boat", "crane"]);
  expect(boat).toBe(0x25b5a5ff);
  const own = [first, second, third].map((color) => light(color ?? 0));
  expect(own).toEqual([...own].sort((one, other) => other - one));
  expect(new Set(own).size).toBe(3);
});

it("gives one that the look doesn't know the color of its rest", () => {
  expect(inksFor(paper, ["crane", "whale"])).toEqual([0x7f9fffff, 0x767a90ff]);
});

it("stays in one ink where a look says nothing about things", () => {
  const { things: _things, ...plain } = paper;
  const all = inksFor(plain, ["crane", "boat", "shop"]);
  expect(new Set(all).size).toBe(3);
  const own = all.map(light);
  expect(own).toEqual([...own].sort((one, other) => other - one));
  expect(sumOf(plain)).toBe(plain.ink);
});

it("goes from the first color of an order to the last one, through all that are between them", () => {
  const order = [0xb4eaf7ff, 0x7f9fffff, 0x6a489cff];
  const all = inOrder({ ...paper, order }, 5);
  expect([all[0], all[2], all[4]]).toEqual(order);
  expect(inOrder({ ...paper, order }, 1)).toEqual([order[1]]);
});

it("has darker shades for a light page than for a dark one", () => {
  const [day, night] = [0xf0f2fbff, 0x11111aff].map((ground) =>
    shadesOf(0x7f9fffff, 3, { ground }).map(light),
  );
  day?.forEach((one, k) => expect(one).toBeLessThan(night?.[k] ?? 0));
});
