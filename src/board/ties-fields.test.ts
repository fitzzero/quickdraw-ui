// Each text of a form stays at its field when somebody copies or deletes some of it, also on a page that has borrowed both. What a
// text is for there, only the engine says, so this asks it before and after.
import { expect, it, vi } from "vitest";
import { entryAt, isIn, whole } from "#bones/address";
import { change } from "#bones/change";
import { readText, writeText } from "#bones/text";
import { entries, isMistake, type Tree } from "#bones/tree";
import { copiesOf } from "#board/copy-of";
import { now } from "#board/follow";
import { goneTogether } from "#board/gone-together";
import { Dice } from "#board/robot";
import { type Node, read } from "#engine/nodes";

// On a busy machine, so many drawings take longer than one test usually may.
vi.setConfig({ testTimeout: 60_000 });

const FIELDS = ["Mail", "Name"];
/** Each field with a label, and with a text for what can be wrong with it, by their names. */
const partsFor = (dice: Dice): readonly (readonly [name: string, says: string])[] =>
  FIELDS.flatMap((name) =>
    dice.shuffle<readonly [string, string]>([
      [name, "field"],
      [`${name} label`, `text "The ${name}", for ${name}`],
      [`${name} fault`, `text "No ${name}", for ${name}, only in wrong`],
    ]),
  );
const fieldOf = (name: string): string => name.replace(/ (?:label|fault)$/, "");
/** A page with such a form, and one or two pages that borrow some of it. */
function formFor(dice: Dice): Tree {
  const parts = partsFor(dice);
  const [here, inRow] = [[], []] as [string[], string[]];
  /** Where each of them is, for the next page that borrows it. */
  const at = new Map<string, string>();
  for (const [name, says] of parts) {
    const isInRow = dice.next() < 0.3;
    (isInRow ? inRow : here).push(`${name}: ${says}`);
    at.set(name, `Desk.${isInRow ? "Bar." : ""}${name}`);
  }
  const lines = ["Desk: screen, 1280 x 800", ...here.map((one) => `  ${one}`)];
  if (inRow.length > 0) {
    lines.push("  Bar: row", ...inRow.map((one) => `    ${one}`));
  }
  for (const page of ["Phone", "Watch"].slice(0, 1 + dice.below(2))) {
    const some = dice.shuffle(parts.map(([name]) => name)).filter(() => dice.next() < 0.7);
    lines.push(`${page}: screen, 390 x 844`);
    // A text belongs to nothing on a page without its field. So nobody borrows it alone.
    for (const name of some.filter((one) => some.includes(fieldOf(one)))) {
      lines.push(`  ${name}: same as ${at.get(name)}`);
      at.set(name, dice.next() < 0.5 ? (at.get(name) ?? "") : `${page}.${name}`);
    }
  }
  const { tree, wrong } = readText(lines.join("\n"));
  expect(wrong).toEqual([]);
  return tree;
}
/** Some boxes of a page, or whole pages. None of them lies in another one. */
function someOf(dice: Dice, tree: Tree): readonly string[] {
  const inIt = entries({ boxes: [dice.pick(tree.boxes)], arrows: [] }).slice(1);
  const isInPage = dice.next() < 0.7 && inIt.length > 1;
  const all = isInPage ? inIt.map(({ path }) => path) : tree.boxes.map(({ name }) => name);
  const some = dice.shuffle(all).slice(0, 1 + dice.below(4));
  return some.filter((path) => !some.some((one) => one !== path && isIn(path, one)));
}

const pathOf = ({ within, box: { name } }: Node): string =>
  within ? `${pathOf(within)}.${name}` : name;
interface Meant {
  readonly to: string;
  /** It says what is wrong with that field. */
  readonly isWrong: boolean;
}
/** The field of each text, as one sees them on their page. */
const meantIn = (tree: Tree): ReadonlyMap<string, Meant> =>
  new Map(
    tree.boxes
      .flatMap((page) => read(tree, page, undefined).nodes)
      .flatMap((node): readonly (readonly [string, Meant])[] => {
        const { field } = node;
        return field ? [[pathOf(node), { to: pathOf(field), isWrong: isMistake(node.whole) }]] : [];
      }),
  );

const SEEDS = Array.from({ length: 500 }, (_, k) => k + 1);
const drawnFor = (seed: number) => {
  const dice = new Dice(seed);
  const tree = formFor(dice);
  const names = someOf(dice, tree);
  return {
    ...{ tree, names, before: meantIn(tree) },
    what: `${names.join()} on ${seed}:\n${writeText(tree)}`,
    isOne: (path: string): boolean => names.some((one) => isIn(path, one)),
  };
};

it("lets a copied text be for the copied field, and the first one stays as it is", () => {
  let count = 0;
  for (const seed of SEEDS) {
    const { tree, names, before, what, isOne } = drawnFor(seed);
    const { changes, boxes } = copiesOf(tree, names);
    const { tree: twice, wrong } = change(tree, changes);
    expect(wrong, what).toEqual([]);
    const after = meantIn(twice);
    for (const [path, meant] of before) {
      expect(after.get(path), `beside a copy of ${what}`).toEqual(meant);
    }
    // A borrowed text says nothing about its field itself.
    const copied = [...before].filter(
      ([path]) => isOne(path) && entryAt(twice, now(path, boxes))?.box.for !== undefined,
    );
    for (const [path, { to, isWrong }] of copied) {
      const copy = { to: now(to, boxes), isWrong };
      expect(after.get(now(path, boxes)), `${path} copied: ${what}`).toEqual(copy);
    }
    count += copied.length;
  }
  expect(count).toBeGreaterThan(100);
});

it("leaves a text at its field on every page when others go, and nothing is wrong with one that is gone", () => {
  const counts = { stays: 0, lost: 0 };
  for (const seed of SEEDS) {
    const { tree, names, before, what, isOne } = drawnFor(seed);
    const { tree: next, moved, wrong } = change(tree, goneTogether(tree, names).changes);
    expect(wrong, what).toEqual([]);
    const after = meantIn(next);
    /** A borrowed label belongs to a field on the page that it comes from. Nobody can say here that it's for another one. */
    const isCut = (path: string, { isWrong }: Meant): boolean => {
      const { box } = entryAt(tree, path) ?? {};
      return !isWrong && box?.same !== undefined && isOne(whole(tree, box).for ?? "");
    };
    for (const [path, meant] of [...before].filter(([one]) => !isOne(one))) {
      const [at, { to, isWrong }] = [now(path, moved), meant];
      if (isOne(to)) {
        // A label is a text like any other now. What says that something is wrong has gone along, maybe to another page.
        const isStill = at === path && entryAt(next, at) !== undefined;
        expect(isStill, `${path} without ${what}`).toBe(!isWrong);
        expect(isStill && after.has(at), `${path} without ${what}`).toBe(false);
        counts.lost += 1;
      } else if (!isCut(path, meant)) {
        expect(after.get(at), `${path} without ${what}`).toEqual({ to: now(to, moved), isWrong });
        counts.stays += 1;
      }
    }
  }
  expect(Math.min(...Object.values(counts)), JSON.stringify(counts)).toBeGreaterThan(100);
});
