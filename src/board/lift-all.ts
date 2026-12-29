// Boxes become parts, one or several in one go. Those that say the same become one of them, and so does a box that says the
// same as a part which is on the board already. And what the board says about the same box on other pages.
import { type Alike, alikeTo, giveThem } from "#board/alike";
import { canLift, lift } from "#board/lift";
import { tiedAsSeen } from "#board/ties";
import { Work } from "#board/work";
import type { Change } from "#bones/act";
import { entryAt, nameIn } from "#bones/address";
import { entries, isForPages, type Tree } from "#bones/tree";

/** A part on the board, and the box that shows it in its old place. */
export interface Made {
  readonly part: string;
  readonly from: string;
  /** It was there before, and said the same. */
  readonly wasThere?: true;
}
export interface AllMade {
  readonly changes: readonly Change[];
  readonly made: readonly Made[];
  /** What stood in a box that shows another one's part now is in there: from the old address to the new one. */
  readonly moved: ReadonlyMap<string, string>;
  /** Those that could be parts, but something on a page would stand elsewhere then. */
  readonly stays: readonly string[];
}
export const canLiftSome = (tree: Tree, paths: readonly string[]): boolean =>
  paths.some((path) => canLift(tree, path));

export function liftAll(tree: Tree, paths: readonly string[]): AllMade {
  const work = new Work(tree);
  const made: Made[] = [];
  const stays: string[] = [];
  const moved = new Map<string, string>();
  for (const { path } of entries(tree).filter((one) => paths.includes(one.path))) {
    const at = work.nowAt(path);
    const twin = canLift(work.tree, at) ? twinOf(work.tree, at) : undefined;
    if (twin !== undefined && showsTwin(work, twin, at)) {
      moved.set(at, twin);
      made.push({ part: twin, from: at, ...(entryAt(tree, twin) && { wasThere: true }) });
      work.given.set(path, twin);
      continue;
    }
    const lifted = lift(work.tree, at);
    if (lifted) {
      lifted.changes.forEach((one) => work.do(one));
      made.push({ part: lifted.part, from: at });
      work.given.set(at, lifted.part);
    } else if (canLift(work.tree, at)) {
      stays.push(path);
    }
  }
  return work.isStuck
    ? { changes: [], made: [], moved, stays }
    : { changes: work.changes, made, moved, stays };
}
/**
 * Lets a box show the part that says the same. When its page shows that one already, what stands at a box in here could go to the
 * one in there. Then nothing happens, and this box gets a part of its own.
 */
function showsTwin(work: Work, twin: string, at: string): boolean {
  const next = new Work(work.tree);
  giveThem(next, twin, [at]);
  if (next.isStuck || tiedAsSeen(work.tree, next.tree).length > 0) {
    return false;
  }
  next.changes.forEach((one) => work.do(one));
  return true;
}
export const saysStays = (path: string): string =>
  `"${nameIn(path)}" stays in its page. Something stands at a box in there, and the page shows that box twice.`;
/** The part on the board that says the same as this box. */
function twinOf(tree: Tree, path: string): string | undefined {
  const own = entryAt(tree, path);
  const parts = own ? tree.boxes.filter(isForPages) : [];
  return parts.find(({ name }) => own && alikeTo(tree, name, [own]).length > 0)?.name;
}

// --- the same boxes on other pages

/** A box that could show a part, too. */
export interface Elsewhere extends Alike {
  readonly part: string;
}
export const elsewhereOf = (tree: Tree, parts: readonly string[]): readonly Elsewhere[] =>
  [...new Set(parts)].flatMap((part) => alikeTo(tree, part).map((one) => ({ ...one, part })));

const pageOf = (path: string): string => path.split(".")[0] ?? path;
/** "The same is on 10 other pages". `here` has the pages on which somebody has just made a part. */
export function saysElsewhere(all: readonly Elsewhere[], here: readonly string[]): string {
  const pages = new Set(all.map(({ path }) => pageOf(path)));
  const own = new Set(here.map(pageOf));
  const others = [...pages].filter((page) => !own.has(page)).length;
  const times = all.filter(({ path }) => own.has(pageOf(path))).length;
  const [first = "", ...more] = [
    ...(times > 0
      ? [times === 1 ? "once more on this page" : `${times} more times on this page`]
      : []),
    ...(others > 0 ? [others === 1 ? "on one other page" : `on ${others} other pages`] : []),
  ];
  return `The same is ${[first, ...more].join(", and ")}${butFor(all)}.`;
}
/** One link in there says which page one is on. So that's another one on each page, and the part has only one of them. */
function butFor(all: readonly Elsewhere[]): string {
  const kinds = new Set(all.flatMap(({ on }) => on));
  if (kinds.size === 0) {
    return "";
  }
  const [kind] = kinds;
  const word = kind === "toggle" ? "switch" : kind;
  return `, but for ${kinds.size === 1 ? `the ${word} that is on` : "what is on"}`;
}
