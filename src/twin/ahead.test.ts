import { expect, it } from "vitest";
import { box, column, drawing, field, picture, row, screen, text } from "#draw/index";
import { type Cell, isRolling, type Page, prepare } from "#engine/page";
import { bones } from "#skin/bones";
import { larger, type Skin, withoutNames } from "#skin/skin";
import { inLetters } from "#twin/ahead";
import { cellsOf, insideOf } from "#twin/css";
import { write } from "#twin/write";
import { DRAWINGS } from "../../demo/drawings";
import office from "../../garden/office";
import quickdraw from "../../garden/quickdraw";

/** Half a size, what a slider in a browser can say, and four and a half times as large. */
const SIZES = [8, 13, 16, 17, 18, 19.5, 20, 22, 24, 28, 32, 40, 72];
const LOOKS: Readonly<Record<string, Skin>> = { bones: withoutNames(bones), office, quickdraw };

/** What the rules say about each box, by its selector and the name of a property. */
function readRules(sheet: string): ReadonlyMap<string, string> {
  const said = new Map<string, string>();
  for (const [, where = "", says = ""] of sheet.matchAll(/^(\.b[^{]*)\{([^}]*)\}$/gm)) {
    for (const selector of where.split(",")) {
      for (const one of says.split(";")) {
        const at = one.indexOf(":");
        said.set(`${selector} ${one.slice(0, at)}`, one.slice(at + 1));
      }
    }
  }
  return said;
}
/** Works one out as a browser does. `em` is as large as the letters that it counts from. */
function valueOf(says: string, em: number): number {
  const [, least = "0", rounded, plain = "0"] =
    /^(?:max\(([\d.]+)px,)?(?:round\(([\d.]+)em,1px\)|([\d.]+)em)\)?$/.exec(says) ?? [];
  const size = rounded === undefined ? Number(plain) * em : Math.floor(Number(rounded) * em + 0.5);
  return Math.max(Number(least), size);
}

const PAGES = Object.values(DRAWINGS).flatMap((tree) =>
  tree.boxes.flatMap(({ kind, name }) => (kind === "screen" ? [[tree, name] as const] : [])),
);
it.each(Object.keys(LOOKS))(
  "counts the same as the page that runs, for every page in %s",
  (name) => {
    const skin = LOOKS[name] as Skin;
    let count = 0;
    for (const [tree, home] of PAGES) {
      const pageIn = (by: number): Page => prepare(tree, home, by === 1 ? skin : larger(skin, by));
      const rules = readRules(inLetters(pageIn(1), pageIn(2)));
      const cells = [...cellsOf(pageIn(1))];
      for (const size of SIZES) {
        const others = [...cellsOf(pageIn(size / 16))];
        count += cells.filter(([cell], k) =>
          compare(rules, cell, others[k]?.[0] as Cell, size),
        ).length;
      }
    }
    expect(count).toBeGreaterThan(1000);
  },
);
/** Says whether there was anything to compare. */
function compare(rules: ReadonlyMap<string, string>, cell: Cell, big: Cell, size: number): boolean {
  if (cell.holds || cell.rows) {
    return false;
  }
  const me = insideOf(`.b${cell.id}`, cell);
  const { words } = big.look;
  const own = valueOf(rules.get(`${me} font-size`) ?? "", size);
  expect(own).toBeCloseTo(words.size, 2);
  expect(valueOf(rules.get(`${me} line-height`) ?? "", own)).toBeCloseTo(words.line, 2);
  const high = rules.get(`.b${cell.id} height`);
  if (high !== undefined && !isRolling(cell)) {
    const isInside = me !== `.b${cell.id}`;
    const least = cell.size[1];
    expect(valueOf(high, isInside ? size : own)).toBe(
      size > 16 ? (big.tall ?? big.size[1]) : least,
    );
  }
  return true;
}

const sheetOf = (boxes: Parameters<typeof screen>[0], skin = LOOKS["bones"] as Skin): string => {
  const tree = drawing({ Home: screen(boxes) });
  const page: Page = prepare(tree, "Home", skin);
  return inLetters(page, prepare(tree, "Home", larger(skin, 2)));
};

it("says what gets larger, and nothing about the rest", () => {
  const sheet = sheetOf({
    Bar: row.high(64)({ Face: picture.wide(32).high(32), Name: text("a").rest }),
    Card: column.wide(400)({ Note: text("b") }),
    Space: box.high(20).wide(20),
  });
  const says = (id: number): readonly string[] =>
    [...readRules(sheet)]
      .filter(
        ([where]) =>
          where.startsWith(`.b${id} `) && !where.includes("font") && !where.includes("line-"),
      )
      .map(([where, what]) => `${where.split(" ")[1]}:${what}`);
  expect(says(1)).toEqual(["height:max(64px,round(4em,1px))"]);
  expect(says(2)).toEqual([]);
  expect(says(4)).toEqual(["width:max(400px,round(25em,1px))"]);
  // Nobody says anything in it, but it's as high as so many lines.
  expect(says(6)).toEqual(["height:max(20px,round(1.33334em,1px))"]);
});

it("lets a box in a row get wider only where another one gives way", () => {
  const bar = (Name: ReturnType<typeof text>): string =>
    sheetOf({ Bar: row({ Rank: text("1").wide(40), Name }) });
  expect(bar(text("a").rest as never)).toContain("width:max(40px,round(2.66668em,1px))");
  expect(bar(text("a"))).not.toContain("width:");
});

it("stands behind the sizes of a page that a build writes, for browsers that can round", () => {
  const tree = drawing({ Home: screen({ Name: text("a"), Mail: field("b") }) });
  const { sheets, head } = write(
    { drawing: tree, screen: "Home", values: { Mail: { value: "", onType: () => undefined } } },
    bones,
  );
  const [first = { rules: "" }, ...others] = sheets;
  const at = first.rules.indexOf("@supports (line-height:round(1em,1px)){");
  expect(at).toBeGreaterThan(first.rules.indexOf(".b1{"));
  expect(first.rules.slice(at)).toContain(".qd>*{font:medium sans-serif}");
  expect(others.some(({ rules }) => rules.includes("round("))).toBe(false);
  expect(head).toContain(first.rules);
});
