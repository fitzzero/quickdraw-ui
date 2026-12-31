// What a tool puts on a page: a box that is something right away, such as a button. Somebody pulls it as large as they
// want it, or only presses, and then it's as large as such a thing is by itself.
import { become } from "#board/become";
import type { Landing } from "#board/land";
import { type Laid, layPage, numberOf, rectOf } from "#board/lay";
import type { Point } from "#board/rect";
import { placeFor } from "#board/size";
import type { Change } from "#bones/act";
import { around, entryAt, join, nameIn } from "#bones/address";
import { change } from "#bones/change";
import { type Sits, sitsAt } from "#bones/place";
import { type Box, hasOwnSize, isPart, type Kind, type Tree } from "#bones/tree";

/** What a tool makes. Without a kind, it's a plain box. */
export type Thing = Kind | undefined;
export interface Size {
  readonly wide: number;
  readonly high: number;
  /** In a column, it's as wide as that. */
  readonly isWhole?: true;
}
const WORDS: Size = { wide: 120, high: 24 };
/** Without a pull, it's about as large as this, in pixels of its page. Words have the size that they need. */
const SIZES: Partial<Record<Kind, Size>> = {
  title: { wide: 160, high: 30, isWhole: true },
  text: { ...WORDS, isWhole: true },
  button: { wide: 96, high: 44 },
  link: { wide: 72, high: 32 },
  field: { wide: 160, high: 44, isWhole: true },
  choice: { wide: 160, high: 44, isWhole: true },
  toggle: { wide: 120, high: 44, isWhole: true },
  tick: { wide: 120, high: 44, isWhole: true },
  slider: { wide: 160, high: 44, isWhole: true },
  picture: { wide: 120, high: 120 },
  model: { wide: 160, high: 160 },
};
const BOX: Size = { wide: 140, high: 88, isWhole: true };
const PART: Size = { wide: 180, high: 56, isWhole: true };
export const sizeOf = (thing: Thing): Size =>
  thing === undefined ? BOX : (SIZES[thing] ?? (isPart(thing) ? PART : BOX));

/**
 * Whoever has just made it says right away what it says, or what it's called: everything that shows words or a name,
 * and a plain box doesn't, because one often draws several of them in a row.
 */
export const asks = (thing: Thing): boolean => thing !== undefined;
/** So high are words at least, however flat somebody pulls them, and so is a slider. Everything else is as high as the hand says. */
export const leastHighOf = (thing: Thing): number | undefined =>
  hasOwnSize(thing) ? sizeOf(thing).high : undefined;

/** The same place, but for what the tool makes. Whoever has only pressed, at this point, hasn't said how large that is. */
export function asThing(laid: Laid, landing: Landing, thing: Thing, pressed?: Point): Landing {
  const { changes, box, after } = landing;
  const more = thing === undefined ? [] : become(after.tree, box, thing);
  const first = change(laid.tree, [...changes, ...more]);
  // A new box is called by what it is, so its name is another one than that of a plain box.
  const [name = nameIn(box)] = more.flatMap((one) => (one.do === "rename" ? [one.name] : []));
  const path = join(around(box), name);
  const own = pressed ? asLargeAsItself(first.tree, path, sideOf(landing, pressed)) : [];
  const { tree, wrong } = change(first.tree, own);
  if (first.wrong.length + wrong.length > 0) {
    return landing;
  }
  const means = after.means.over === box ? { ...after.means, over: path } : after.means;
  const next = layPage(tree, laid.page.screen, means);
  return {
    ...{ ...landing, box: path, changes: [...changes, ...more, ...own] },
    ...{ after: next, rect: rectOf(next.part, numberOf(next.page, path)) },
  };
}
/** In which third of it somebody has pressed. */
function sideOf({ rect }: Landing, [x]: Point): Sits {
  const share = (x - rect.x) / Math.max(1, rect.wide);
  return share < 1 / 3 ? "start" : share > 2 / 3 ? "end" : "middle";
}
/** Whatever says something is as large as its words. Then it's no longer as wide as its room, so it goes to a side. */
function asLargeAsItself(tree: Tree, path: string, side: Sits): readonly Change[] {
  const box = entryAt(tree, path)?.box;
  if (!box || !hasOwnSize(box.kind)) {
    return [];
  }
  const not = (["wide", "high"] as const).filter((fact) => box[fact] !== undefined);
  const across = sitsAt(box.at, 0);
  // "middle" alone means both directions, and some were only meant to be in the middle of the height.
  const goes = across === "middle" ? side : isFilling(tree, path, box) ? "start" : across;
  const at = goes === across ? box.at : placeFor(goes, sitsAt(box.at, 1));
  const facts = at === undefined || at === box.at ? {} : { at };
  return not.length > 0 || "at" in facts
    ? [{ do: "set", box: path, facts, ...(not.length > 0 && { not }) }]
    : [];
}
/** Only a place keeps a button from filling a whole column. */
function isFilling(tree: Tree, path: string, { kind, at }: Box): boolean {
  const isInRow = entryAt(tree, around(path))?.box.row === true;
  return (kind === "button" || kind === "link") && !isInRow && sitsAt(at, 0) === "fill";
}
