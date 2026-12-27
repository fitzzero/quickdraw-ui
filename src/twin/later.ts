// What a drawing says that its page can't show yet, so that nobody takes it for a mistake.
import { isIn, whole } from "#bones/address";
import { type Box, entries, type Tree } from "#bones/tree";
import { wayTo } from "#engine/nodes";

/** A field higher than this is for many lines. */
const ONE_LINE = 64;
const REASONS: readonly (readonly [what: string, is: (box: Box, around?: Box) => boolean])[] = [
  ["solid", ({ thick }) => thick !== undefined],
  ["turned", ({ turned }) => turned !== undefined],
  ["in front of or behind another box", ({ near = [] }) => near.some(({ side }) => !wayTo(side))],
  // On top of a page, it stands there. But where it takes room, it has its place already.
  [
    "placed beside another box",
    ({ near = [], over }) => over === undefined && near.some(({ side }) => wayTo(side)),
  ],
  [
    "a field for many lines",
    ({ kind, rest, high = 0 }, around) =>
      kind === "field" && (high > ONE_LINE || (rest === true && around?.row !== true)),
  ],
];

/** Such as "Gold and Ruby: solid". */
export function later(tree: Tree, screen: string): readonly string[] {
  const names = new Map<string, Set<string>>();
  for (const { box, path, parent } of entries(tree)) {
    if (!isIn(path, screen)) {
      continue;
    }
    const { over } = whole(tree, box);
    const own = over === undefined ? box : { ...box, over };
    const reasons = REASONS.filter(([, is]) => is(own, parent?.box)).map(([what]) => what);
    if (reasons.length > 0) {
      const why = reasons.join(" and ");
      names.set(why, (names.get(why) ?? new Set()).add(box.name));
    }
  }
  return [...names].map(([why, boxes]) => `${listed([...boxes])}: ${why}`);
}
const listed = (names: readonly string[]): string =>
  names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
