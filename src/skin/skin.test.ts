import { expect, it } from "vitest";
import { bones } from "#skin/bones";
import { boxes, seen, sizesOf } from "#skin/fixture";
import { inDark, inLight, lookOf, type Skin, withoutNames } from "#skin/skin";

const plain: Skin = { ...bones, kinds: {}, many: {}, low: {}, over: {}, inOver: {} };

it("puts together what fits a box, and the most exact word wins", () => {
  const skin: Skin = {
    ...plain,
    kinds: { column: { pad: [1, 2], gap: 3, fill: 0x111111ff }, text: { round: 4 } },
    many: { pad: 5 },
    boxes: { "Home.Part": { gap: 6, round: 6 }, "Home.Box": { gap: 7 } },
  };
  const column = lookOf(skin, seen({}, { holds: true }));
  expect([column.padY, column.padX, column.gap, column.fill]).toEqual([1, 2, 7, 0x111111ff]);
  const row = lookOf(skin, seen({ many: true }, { holds: true, addresses: ["Home.Part"] }));
  expect([row.padY, row.padX, row.gap, row.round]).toEqual([5, 5, 6, 6]);
  expect(lookOf(skin, seen({ kind: "text" })).round).toBe(4);
});

it("fills a box by how deep it lies, when nothing else says it", () => {
  const { depths } = bones.paper;
  const fills = [0, 1, 2, 3, 9].map((depth) => lookOf(plain, seen({}, { depth })).fill);
  expect(fills).toEqual([depths[0], depths[1], depths[2], depths[3], depths[3]]);
});

it("gives a button that holds boxes the room of a column and its own colors", () => {
  const card = lookOf(bones, seen({ kind: "button" }, { holds: true }));
  const { column, button } = bones.kinds;
  expect([card.padY, card.padX]).toEqual(column?.pad);
  expect([card.fill, card.edge, card.ink]).toEqual([button?.fill, button?.edge, button?.ink]);
});

it("lets whatever can be pressed keep its colors on top of something", () => {
  const onTop = seen({ kind: "button", over: "Home" }, { isInOver: true });
  expect(lookOf(bones, onTop)).toEqual(lookOf(bones, seen({ kind: "button" })));
  expect(lookOf(bones, seen({ over: "Home" })).fill).toBe(bones.over?.fill);
});

it("moves nothing in the dark, and leaves no color of the light", () => {
  const [light, dark] = [inLight(bones), inDark(bones)];
  for (const box of boxes) {
    const [day, night] = [lookOf(light, box), lookOf(dark, box)];
    expect(sizesOf(night)).toEqual(sizesOf(day));
    for (const color of ["fill", "edge", "ink", "pressed"] as const) {
      const isNothing = day[color] === 0;
      expect(night[color] === day[color], `${box.box.kind} ${color}`).toBe(isNothing);
    }
  }
  expect(inDark(dark)).toBe(dark);
});

it("is big enough for a finger", () => {
  const high = (kind: "button" | "field" | "toggle" | "link"): number =>
    lookOf(bones, seen({ kind })).high;
  expect([high("button"), high("field"), high("toggle")]).toEqual([44, 44, 44]);
  expect(high("link")).toBeGreaterThanOrEqual(24);
});

it("has room for two lines of text in a row of 72", () => {
  const row = lookOf(bones, seen({ row: true, many: true }, { holds: true }));
  const column = lookOf(bones, seen({}, { holds: true, isInLow: true }));
  const { line } = bones.words;
  expect(2 * row.padY + 2 * column.padY + column.gap + 2 * line).toBeLessThanOrEqual(72);
  const alone = lookOf(bones, seen({ many: true }, { holds: true }));
  expect(2 * alone.padY + alone.gap + 2 * line).toBeLessThanOrEqual(72);
});

it("has room between a name and what is in its box", () => {
  // Half of a name lies in the box, and whatever it holds begins below its padding.
  const { line = 0 } = bones.names ?? {};
  for (const box of boxes.filter(({ holds }) => holds)) {
    expect(lookOf(bones, box).padY, `${box.box.kind}`).toBeGreaterThan(line / 2);
  }
});

it("can leave the names out", () => {
  expect(withoutNames(bones)).toEqual({ ...bones, names: undefined });
});
