import { expect, it, vi } from "vitest";
import { surfaceWith } from "#web/board/fixture";
import { iconOf } from "#web/board/icons";
import { toolsOf } from "#web/board/toolbar";
import { GROUPS, MORE, type Tool, Tools } from "#web/board/tools";

const ALL: readonly Tool[] = [...GROUPS.flat(), ...MORE];
const named = (says: string): Tool => ALL.find((tool) => tool.says === says) as Tool;
const [SELECT, HAND, TRY, BOX, WORDS] = ["Select", "Hand", "Try", "Box", "Words"].map(named) as [
  ...[Tool, Tool, Tool],
  Tool,
  Tool,
];

it("goes back to Select after one thing, unless somebody keeps the tool", () => {
  const onChange = vi.fn();
  const tools = new Tools(onChange);
  expect([tools.chosen, tools.isSelecting]).toEqual([SELECT, true]);
  tools.choose(BOX);
  expect([tools.now, tools.isKept]).toEqual([BOX, false]);
  tools.done();
  expect(tools.now).toBe(SELECT);
  expect(onChange).toHaveBeenCalledTimes(2);
  // A second time keeps it, and a third time is enough of it.
  tools.choose(BOX);
  tools.choose(BOX);
  tools.done();
  expect([tools.now, tools.isKept]).toEqual([BOX, true]);
  tools.choose(BOX);
  expect([tools.now, tools.isKept]).toEqual([SELECT, false]);
  // Another one isn't kept because this one was.
  tools.choose(BOX);
  tools.choose(BOX);
  tools.choose(WORDS);
  expect([tools.now, tools.isKept]).toEqual([WORDS, false]);
  // This one makes nothing. So it stays anyway, and nobody has to hear of a second press.
  onChange.mockClear();
  tools.choose(HAND);
  tools.choose(HAND);
  expect([tools.now, tools.isKept]).toEqual([HAND, false]);
  expect(onChange).toHaveBeenCalledTimes(1);
});

it("pushes the board for as long as somebody holds the key for that", () => {
  const tools = new Tools(() => undefined);
  tools.choose(BOX);
  tools.push(true);
  // The bar still shows the one that comes back.
  expect([tools.now, tools.chosen]).toEqual([HAND, BOX]);
  tools.push(false);
  expect(tools.now).toBe(BOX);
});

it("gives whoever may only look those that change nothing, and takes away what they had", () => {
  const tools = new Tools(() => undefined);
  tools.choose(BOX);
  tools.let(false);
  expect(tools.now).toBe(SELECT);
  expect(ALL.filter((tool) => tools.has(tool))).toEqual([HAND, SELECT, TRY]);
  for (const letter of "pbrtufiac") {
    expect(tools.chooseBy(letter), letter).toBe(false);
  }
  expect([tools.chooseBy("h"), tools.now]).toEqual([true, HAND]);
  expect([tools.chooseBy("g"), tools.now]).toEqual([true, TRY]);
  tools.let(true);
  expect([tools.chooseBy("B"), tools.now]).toEqual([true, BOX]);
  expect(["Enter", " ", "x", ""].map((key) => tools.chooseBy(key))).toEqual(Array(4).fill(false));
});

it("has a sign, a name and a line about each, and no letter for two of them", () => {
  const letters = ALL.flatMap(({ keys }) => [...keys]);
  expect(new Set(letters).size).toBe(letters.length);
  expect(new Set(ALL.map(({ says }) => says)).size).toBe(ALL.length);
  for (const tool of ALL) {
    expect(iconOf(tool.icon), tool.says).toMatch(/<(path|rect)/);
    // Whoever selects needs no words for that.
    expect(tool.hints.length > 0, tool.says).toBe(tool !== SELECT);
  }
  expect(named("Picture").hints[0]).toEqual(["Click", "and write"]);
  expect(named("3D model").hints[0]).toEqual(["Click", "and write"]);
  expect(BOX.hints[2]).toEqual(["Click", "puts one there"]);
});

it("puts as many into the bar as there is room for, and all others behind More", () => {
  const surface = surfaceWith("Page: screen, 390 x 844\n");
  const { tools } = surface;
  for (const canDraw of [true, false]) {
    tools.let(canDraw);
    const own = ALL.filter((tool) => tools.has(tool));
    for (let count = 3; count <= 14; count++) {
      for (const chosen of own) {
        tools.rest();
        tools.choose(chosen);
        const shown = (toolsOf(surface, count).always ?? []).flat();
        const behind = shown.at(-1)?.opens ?? [];
        const more = behind.length > 0 ? 1 : 0;
        expect(shown.length).toBeLessThanOrEqual(Math.max(count, more + 2));
        // Each of them is in one of the two places, and only there.
        const names = [...shown.slice(0, shown.length - more), ...behind].map(({ says }) => says);
        expect([...names].sort()).toEqual(own.map(({ says }) => says).sort());
        // The bar itself always shows which one is chosen.
        const on = shown.filter(({ isOn }) => isOn).map(({ says }) => says);
        expect(on).toEqual([chosen.says]);
        expect(shown.some(({ says }) => says === "Select")).toBe(true);
      }
    }
  }
});
