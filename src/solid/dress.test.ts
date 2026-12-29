// What a look with things and panels says to whoever has no compiler, and what a compiler can't see.
import { expect, it } from "vitest";
import { column, drawing, screen, text } from "#draw/index";
import { asLook } from "#flesh/dress";
import { bones } from "#skin/bones";
import type { Skin, WholeLook } from "#skin/skin";
import { dress } from "#solid/dress";

const Page = drawing({
  Home: screen({ Side: column({ Name: text("Ada") }), Note: column.over("Home")({ Says: text }) }),
});
const { paper, words } = asLook(bones);
const LOOK = {
  ...{ name: "x", words, paper: { ...paper, depths: [0] } },
  ...{ behind: { fill: 0xff }, kinds: {} },
} as const;
/** Without anybody who checks it first. */
const withBoxes = (boxes: Record<string, unknown>): Skin =>
  dress<unknown, WholeLook>(Page, { ...LOOK, boxes } as WholeLook);

it("lets a panel stand at an angle", () => {
  const skin = withBoxes({ Side: { turned: { right: 9, up: 2 } } });
  expect(skin.name).toBe("x");
});

it("refuses that for a whole page, and for what lies on top of one", () => {
  const WHY = "can't stand turned: a whole page and what lies on top of one are always flat";
  expect(() => withBoxes({ Home: { turned: { right: 9 } } })).toThrow(`"Home" ${WHY}`);
  expect(() => withBoxes({ Note: { turned: { right: 9 } } })).toThrow(`"Note" ${WHY}`);
});

it("refuses more degrees than anybody can read at", () => {
  const WHY = "can't stand turned by that much: 20 degrees are the most, and 1 is the least";
  expect(() => withBoxes({ Side: { turned: { left: 21 } } })).toThrow(`"Side" ${WHY}`);
  expect(() => withBoxes({ Side: { turned: { up: 0 } } })).toThrow(WHY);
});
