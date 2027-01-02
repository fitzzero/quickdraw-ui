// A slider in a look with more than flat colors: what lies on its line, and how it gets from one state to the next.
import { expect, it } from "vitest";
import { drawing, screen, slider } from "#draw/index";
import { type Fixture, layPage } from "#engine/fixture";
import { MORE, Shapes } from "#engine/shape";
import { shareOf, slideIn } from "#engine/slider";
import { asLook, dress } from "#flesh/dress";
import { Tailor } from "#flesh/dresser";
import { kindOf, read, ROUND } from "#flesh/numbers";
import { bones } from "#skin/bones";
import type { StateLook } from "#skin/skin";

const Sound = drawing({ Sound: screen({ Loud: slider }) });
const [WHITE, GRAY, BLACK] = [0xffffffff, 0x808080ff, 0x000000ff];
const [BAR, KNOB, BAD, DEAD, PALE] = [0x1d4ed8ff, 0x0b2a80ff, 0xb3261eff, 0xb9beca80, 0xeceef3ff];
const { paper, words } = asLook(bones);
const skin = dress(Sound, {
  ...{ name: "x", words, paper: { ...paper, depths: [0] }, behind: { fill: WHITE } },
  kinds: {
    slider: {
      ...{ fill: WHITE, line: 1, edge: GRAY },
      hover: { fill: BLACK, ms: 100 },
      press: { fill: GRAY },
      on: { fill: BAR, edge: KNOB },
      off: { fill: PALE, edge: DEAD },
      wrong: { edge: BAD },
    },
  },
});
const nothing = (): void => undefined;
const pageWith = (given: object): Fixture =>
  layPage(
    Sound,
    "Sound",
    { wide: 200, high: 300 },
    { skin, values: { Loud: { value: 50, onChoose: nothing, ...given } } },
  );
/** The colors of its line, of the bar and of its knob at this time, and how round the line is. */
function see(tailor: Tailor, { part, find }: Fixture, time: number): readonly number[] {
  const [cell, shapes] = [find("Loud"), new Shapes()];
  tailor.begin(time, false);
  tailor.open(part);
  tailor.slider(part, cell, slideIn(part, cell, shareOf(part.given[cell.at])), shapes);
  const all = Array.from({ length: shapes.count }, (_, k) => k)
    .filter((k) => kindOf(shapes, k) !== MORE)
    .map((k) => read(shapes, k));
  return [...all.map(([fill = 0]) => fill), all[0]?.[ROUND] ?? 0];
}
const colorsWith = (given: object): readonly number[] =>
  see(new Tailor(skin.paper), pageWith(given), 0).slice(0, 3);

it("is a line, a bar in the color of a switch that is on, and a knob in that of its edge", () => {
  expect(see(new Tailor(skin.paper), pageWith({}), 0)).toEqual([WHITE, BAR, KNOB, 3]);
  // Without a number, there is nothing on its line.
  expect(see(new Tailor(skin.paper), pageWith({ value: null }), 0)).toEqual([WHITE, 3]);
});

it("has a knob in the color of its bar when a look only says that one, and the bar of a switch when it only says the knob", () => {
  const { kinds, ...others } = asLook(bones);
  const colorsIn = (on: StateLook): readonly number[] => {
    const toggle = { ...kinds?.toggle, on: { fill: BAR, edge: WHITE } };
    const own = dress(Sound, { ...others, kinds: { ...kinds, toggle, slider: { on } } });
    const given = { value: 50, onChoose: nothing };
    const at = layPage(
      Sound,
      "Sound",
      { wide: 200, high: 300 },
      { skin: own, values: { Loud: given } },
    );
    return see(new Tailor(own.paper), at, 0).slice(1, 3);
  };
  expect(colorsIn({ fill: GRAY })).toEqual([GRAY, GRAY]);
  expect(colorsIn({ edge: BLACK })).toEqual([BAR, BLACK]);
  expect(colorsIn({ fill: GRAY, edge: BLACK })).toEqual([GRAY, BLACK]);
  // The knob of this switch is as light as the page.
  expect(colorsIn({})).toEqual([BAR, BAR]);
});

it("says with its knob that something is wrong, and is pale as a whole while nobody can use it", () => {
  expect(colorsWith({ wrong: true })).toEqual([WHITE, BAR, BAD]);
  expect(colorsWith({ onChoose: null })).toEqual([PALE, DEAD, DEAD]);
  expect(colorsWith({ onChoose: null, wrong: true })).toEqual([PALE, DEAD, DEAD]);
});

it("glides to what it looks like below a hand, and only its line does", () => {
  const [page, tailor] = [pageWith({}), new Tailor(skin.paper)];
  const { part, find } = page;
  const spot = { part, at: find("Loud").at };
  const lineAt = (time: number): number => (see(tailor, page, time)[0] ?? 0) >>> 24;
  expect(lineAt(1000)).toBe(255);
  expect(tailor.touch([spot], undefined)).toEqual([part]);
  expect(lineAt(2000)).toBe(255);
  // Halfway in time, it has three quarters behind it.
  expect(lineAt(2050)).toBe(64);
  expect(see(tailor, page, 2100).slice(0, 3)).toEqual([BLACK, BAR, KNOB]);
  // Somebody holds it down.
  tailor.touch([spot], spot);
  lineAt(3000);
  expect(see(tailor, page, 3500).slice(0, 3)).toEqual([GRAY, BAR, KNOB]);
});
