// Which field a text is for, on random drawings: in whatever order somebody asks, it's the same as with a slow and simple way. And
// thousands of them are read in a moment, because anybody can send such a drawing.
import { expect, it, vi } from "vitest";
import { isIn, join } from "#bones/address";
import { FieldFinder } from "#bones/field-finder";
import { change } from "#bones/lines";
import { readText, writeText } from "#bones/text";
import { type Box, entries, type Tree } from "#bones/tree";
import { Dice } from "#board/robot";

vi.setConfig({ testTimeout: 60_000 });

/** With so few of them, the same name often stands in several boxes, also in one that holds another one of that name. */
const NAMES = ["Mail", "Phone", "Row", "Card"];
const KINDS = ["field", "toggle", "button", undefined, undefined] as const;
function randomTree(dice: Dice): Tree {
  let left = 40;
  const boxes = (depth: number): readonly Box[] =>
    dice
      .shuffle(NAMES)
      .slice(0, dice.below(NAMES.length + 1))
      .flatMap((name) => {
        left -= 1;
        const kind = dice.pick(KINDS);
        const isPart = kind === undefined && dice.next() < 0.2;
        const inside = isPart || depth === 4 || dice.next() < 0.3 ? [] : boxes(depth + 1);
        const box: Box = {
          name,
          ...(kind && { kind }),
          ...(isPart && { same: dice.pick(["Mail", "Parts.Mail", "Parts.Phone", "Parts.Row"]) }),
          ...(inside.length > 0 && { inside }),
        };
        return left > 0 ? [box] : [];
      });
  const parts: Box = {
    name: "Parts",
    inside: [
      { name: "Mail", kind: "field" },
      { name: "Phone", same: "Parts.Mail" },
      { name: "Row" },
    ],
  };
  return {
    boxes: [
      { name: "One", inside: boxes(1) },
      { name: "Two", inside: boxes(1) },
      { name: "Mail", kind: "field" },
      parts,
    ],
    arrows: [],
  };
}

interface Spot {
  readonly box: Box;
  readonly path: string;
}
const spotsIn = (boxes: readonly Box[], into = ""): readonly Spot[] =>
  boxes.flatMap((box) => {
    const path = join(into, box.name);
    return [{ box, path }, ...spotsIn(box.inside ?? [], path)];
  });
/** The other way: it looks at every box each time. Nothing comes back when there is none, and "two" when nobody knows which. */
function slowly({ boxes }: Tree, address: string, from: string): string | undefined {
  const all = spotsIn(boxes);
  const canBe = ({ kind, same }: Box): boolean =>
    same === undefined
      ? kind === "field" || kind === "toggle"
      : all.some(({ box, path }) => path === same && canBe(box));
  const some = all.filter(({ box }) => canBe(box)).map(({ path }) => path);
  const isSameTop = !from.includes(".") || address.split(".")[0] === from.split(".")[0];
  if (some.includes(address) && isSameTop) {
    return address;
  }
  const between = "(?:.*\\.)?";
  const like = new RegExp(`^${between}${address.split(".").join(`\\.${between}`)}$`);
  const called = some.filter((path) => like.test(path));
  const names = from.split(".").slice(0, -1);
  const homes = names.map((_, k) => names.slice(0, k + 1).join(".")).reverse();
  const near = homes.map((home) => called.filter((path) => isIn(path, home)));
  const those = near.find((one) => one.length > 0) ?? (some.includes(address) ? [address] : called);
  return those.length === 0
    ? undefined
    : (those.find((path) => those.every((one) => isIn(one, path))) ?? "two");
}

it("is the nearest one with that name, whoever asks first", () => {
  const counts = { one: 0, two: 0, none: 0 };
  for (let seed = 1; seed <= 300; seed++) {
    const dice = new Dice(seed);
    const tree = randomTree(dice);
    const [all, finder] = [entries(tree), new FieldFinder(tree)];
    for (let k = 0; k < 30; k++) {
      const from = dice.pick(all);
      const some = dice.pick(all).path.split(".");
      const address = some.filter((_, n) => n === some.length - 1 || dice.next() < 0.4).join(".");
      const found = finder.find(address, from);
      const is = typeof found === "object" ? found.path : found && "two";
      expect(is, `${address} from ${from.path} on ${seed}`).toBe(slowly(tree, address, from.path));
      counts[is === undefined ? "none" : is === "two" ? "two" : "one"] += 1;
    }
  }
  expect(Math.min(...Object.values(counts)), JSON.stringify(counts)).toBeGreaterThan(300);
});

it("is found again by its shortest address", () => {
  for (let seed = 1; seed <= 200; seed++) {
    const dice = new Dice(seed);
    const tree = randomTree(dice);
    const [all, finder] = [entries(tree), new FieldFinder(tree)];
    for (const { path } of all.filter((one) => slowly(tree, one.path, "") === one.path)) {
      const from = dice.pick(all);
      if (slowly(tree, path, from.path) !== path) {
        continue;
      }
      const address = finder.short(path, from);
      const found = finder.find(address, from);
      expect(
        typeof found === "object" ? found.path : found,
        `${address} from ${from.path} on ${seed}`,
      ).toBe(path);
      expect(slowly(tree, address, from.path), `${address} from ${from.path} on ${seed}`).toBe(
        path,
      );
      expect(path.split(".").length).toBeGreaterThanOrEqual(address.split(".").length);
    }
  }
});

/** So long nobody waits, also on a busy machine. When each text looks through its whole page, it's ten times as much and more. */
const MOMENT = 2000;
const takes = (work: () => unknown): number => {
  const start = performance.now();
  work();
  return performance.now() - start;
};
const lines = (count: number, line: (k: number) => string): string =>
  Array.from({ length: count }, (_, k) => line(k)).join("");
it.each([
  [
    "are for no field at all",
    `P: screen\n${lines(6000, (k) => `  T${k}: text "x", for Nobody\n`)}`,
    6000,
  ],
  [
    "are for something else",
    `P: screen\n  B: button "x"\n${lines(6000, (k) => `  T${k}: text "x", for B\n`)}`,
    6000,
  ],
  [
    "each have a field of the same name beside them",
    `P: screen\n${lines(3000, (k) => `  C${k}\n    T: text "x", for F\n    F: field\n`)}`,
    0,
  ],
  [
    "could all be for any of a thousand fields",
    `P: screen\n${lines(2000, (k) => `  C${k}\n    F: field\n`)}  D\n${lines(2000, (k) => `    T${k}: text "x", for F\n`)}`,
    2000,
  ],
])("reads thousands of texts in a moment that %s", (_, text, count) => {
  expect(takes(() => readText(text))).toBeLessThan(MOMENT);
  const { tree, wrong } = readText(text);
  expect(wrong).toHaveLength(count);
  expect(takes(() => writeText(tree))).toBeLessThan(MOMENT);
  // One more line about it costs its own page, and nothing for each other text.
  expect(takes(() => change(tree, 'add New: text "x", for F'))).toBeLessThan(MOMENT);
});
