import { expect, it } from "vitest";
import { bones } from "#skin/bones";
import { boxes, seen, sizesOf } from "#skin/fixture";
import {
  inDark,
  inLight,
  larger,
  lookOf,
  SIGN,
  type Skin,
  skinWantsOptions,
  SWATCH,
  withoutNames,
} from "#skin/skin";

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

it("says how long a row is on its way, for all lists or for one, and it's 240 without that", () => {
  const row = seen({ many: true }, { holds: true, addresses: ["Home.Part"] });
  expect([lookOf(bones, row).moves, lookOf(plain, row).moves]).toEqual([240, 240]);
  const skin: Skin = { ...plain, many: { moves: 260 }, boxes: { "Home.Part": { moves: 0 } } };
  expect(lookOf(skin, row).moves).toBe(0);
  expect(lookOf(skin, seen({ many: true }, { holds: true })).moves).toBe(260);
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

it("leaves room at the end of whatever opens something, for the sign that says so", () => {
  const tailOf = (...one: Parameters<typeof seen>): number => lookOf(bones, seen(...one)).tail;
  const [sign, round] = [SIGN.wide + SIGN.gap, SWATCH.size + SWATCH.gap];
  // Each of them comes after another one, in the same skin. So none takes over the look of the one before.
  expect(tailOf({ kind: "field" })).toBe(0);
  expect(tailOf({ kind: "field" }, { picks: "date" })).toBe(sign);
  expect(tailOf({ kind: "field" }, { picks: "color" })).toBe(round);
  expect(tailOf({ kind: "field" }, { picks: "time" })).toBe(sign);
  expect(tailOf({ kind: "field" }, { picks: "file" })).toBe(sign);
  expect(tailOf({ kind: "field" })).toBe(0);
  expect(tailOf({ kind: "choice" })).toBe(sign);
  expect(tailOf({ kind: "choice", row: true })).toBe(0);
  // It's the look of a field in everything else, however deep that lies.
  for (const depth of [0, 2]) {
    const own = lookOf(bones, seen({ kind: "field" }, { depth, picks: "color" }));
    expect({ ...own, tail: 0 }).toEqual(lookOf(bones, seen({ kind: "field" }, { depth })));
  }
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

it("grows with the words of whoever needs them larger, and nothing else does", () => {
  const twice = larger(bones, 2);
  for (const box of boxes) {
    const [before, after] = [lookOf(bones, box), lookOf(twice, box)];
    expect(sizesOf({ ...after, words: before.words })).toEqual(sizesOf(before));
    expect([after.fill, after.ink, after.edge]).toEqual([before.fill, before.ink, before.edge]);
    const { size, line } = before.words;
    expect(after.words).toEqual({ ...before.words, size: size * 2, line: line * 2 });
  }
  const { size = 0, line = 0 } = bones.names ?? {};
  expect([twice.names?.size, twice.names?.line, twice.larger]).toEqual([size * 2, line * 2, 2]);
  expect(larger(twice, 1.5).larger).toBe(3);
  // The dark side has only colors, and still fits.
  expect(inDark(twice).words).toEqual(twice.words);
  const spaced = larger({ ...bones, words: { ...bones.words, track: 0.5, line: 21 } }, 1.5).words;
  expect([spaced.track, spaced.line]).toEqual([0.75, 32]);
});

it("dresses the options popup and its rows without turning options on by default", () => {
  for (const skin of [bones, inLight(bones), inDark(bones), larger(bones, 1.5)]) {
    expect(skin.options).toBeUndefined();
    expect(skinWantsOptions(skin, ["Invite.Who"])).toBe(false);
  }
  const popup = lookOf(
    bones,
    seen({ over: "Invite", scrolls: true }, { holds: true, isOptions: true }),
  );
  expect([popup.padY, popup.padX, popup.gap, popup.fill]).toEqual([6, 6, 2, bones.over?.fill]);
  const item = lookOf(
    { ...bones, many: { pad: [8, 12] } },
    seen({ kind: "text", many: true }, { isInOver: true, isListOption: true }),
  );
  expect([item.high, item.round, item.fill, item.line, item.on.fill]).toEqual([
    44,
    6,
    0,
    0,
    bones.paper.mark,
  ]);
  const custom: Skin = {
    ...bones,
    options: { pad: 10, round: 14, words: { size: 14 } },
    boxes: { "Invite.Who.Options": { gap: 4 }, "Invite.Who.Option": { high: 40 } },
  };
  expect(skinWantsOptions(custom, ["Other.Pick"])).toBe(true);
  expect(
    skinWantsOptions({ ...bones, boxes: { "Invite.Who.Option": { high: 40 } } }, ["Invite.Who"]),
  ).toBe(true);
  expect(larger(custom, 2).options?.words?.size).toBe(28);
  const customPopup = lookOf(
    custom,
    seen(
      { over: "Invite", scrolls: true },
      { holds: true, isOptions: true, addresses: ["Invite.Who.Options"] },
    ),
  );
  expect([customPopup.padY, customPopup.round, customPopup.gap]).toEqual([10, 14, 4]);
  const customItem = lookOf(
    custom,
    seen({ kind: "text", many: true }, { isListOption: true, addresses: ["Invite.Who.Option"] }),
  );
  expect(customItem.high).toBe(40);
});
