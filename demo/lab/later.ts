// What a drawing says that its page can't show yet, so that nobody takes it for a mistake.
import { type Box, entries, type Tree } from "@fitzzero/quickdraw-ui/bones";

/** A field higher than this is for many lines. */
const ONE_LINE = 64;
const REASONS: readonly (readonly [what: string, is: (box: Box, around?: Box) => boolean])[] = [
  ["solid", ({ thick }) => thick !== undefined],
  ["turned", ({ turned }) => turned !== undefined],
  [
    "in front of or behind another box",
    ({ near }) => near?.some(({ side }) => side === "in front of" || side === "behind") === true,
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
    if (path !== screen && !path.startsWith(`${screen}.`)) {
      continue;
    }
    const reasons = REASONS.filter(([, is]) => is(box, parent?.box)).map(([what]) => what);
    if (reasons.length > 0) {
      const why = reasons.join(" and ");
      names.set(why, (names.get(why) ?? new Set()).add(box.name));
    }
  }
  return [...names].map(([why, boxes]) => `${listed([...boxes])}: ${why}`);
}
const listed = (names: readonly string[]): string =>
  names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
