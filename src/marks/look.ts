// What words look like that stand out in a text. The style sheets ask here, and so does whoever draws them, so both say the same.
import type { MarksKit, Stretch, Under } from "#engine/marks";
import { faded } from "#skin/mix";
import type { Color, Full, Letters, LinkMark, Marks } from "#skin/skin";

/** Which word of a look each tag is about. */
const NAMES = { a: "link", b: "bold", code: "code" } as const satisfies Readonly<
  Record<string, keyof Marks>
>;
export type Tag = keyof typeof NAMES;
/** The tags around some words, from the outside in. */
const tagsOf = ({ to, isBold, isCode }: Stretch): readonly Tag[] => [
  ...(to === undefined ? [] : (["a"] as const)),
  ...(isBold ? (["b"] as const) : []),
  ...(isCode ? (["code"] as const) : []),
];

/** What a look says about them, with the size as a part of the letters around them. */
export interface Marked extends Omit<LinkMark, "size" | "hover"> {
  readonly by: number;
}
/** So they look when nobody says it. Letters that are all equally wide look larger than others. */
const USUAL: Readonly<Record<Tag, Marked>> = {
  a: { by: 1, round: 3, under: true },
  b: { weight: 700, by: 1 },
  code: { font: "ui-monospace, Menlo, Consolas, monospace", by: 0.9, round: 4, pad: 3 },
};
/** Without a color of its own, what lies behind code has so much of the color of its words. That works on every ground. */
export const QUIET = 0.08;
/**
 * All that is said about the words with this tag, the strongest last. A size is meant beside the letters of the page. So in a title they
 * are as much larger as that is, and a look says it only once. And bold words never get thinner than those around them. `isLit` says that
 * a hand is on them.
 */
export function markOf({ marks, words }: Full, tag: Tag, isLit = false): Marked {
  const usual = USUAL[tag];
  const all = (marks?.all ?? []).map((one): LinkMark | undefined => one[NAMES[tag]]);
  const lit = isLit ? all.map((one) => one?.hover) : [];
  const { size, hover: _hover, ...own }: LinkMark = Object.assign({}, ...all, ...lit);
  const by = marks && size !== undefined ? size / marks.beside : usual.by;
  const { weight = usual.weight } = own;
  return {
    ...{ ...usual, ...own, by },
    ...(weight !== undefined && { weight: tag === "b" ? Math.max(weight, words.weight) : weight }),
  };
}

export const lettersOf: MarksKit["lettersOf"] = (look, stretch, ink, isLit) => {
  let [letters, color]: [Letters, Color] = [look.words, ink];
  for (const tag of tagsOf(stretch)) {
    const {
      by,
      font = letters.font,
      weight = letters.weight,
      ink: own = color,
    } = markOf(look, tag, isLit);
    letters = { ...letters, font, weight, size: letters.size * by };
    // Nobody types code in capitals because a title is in some.
    letters = tag === "code" ? { ...letters, caps: false } : letters;
    color = own;
  }
  return [letters, color];
};
export const patchOf: MarksKit["patchOf"] = (look, stretch, tag, ink, isLit) => {
  const tags = tagsOf(stretch);
  let color = ink;
  for (const one of tags.slice(0, tags.indexOf(tag as Tag) + 1)) {
    color = markOf(look, one, isLit).ink ?? color;
  }
  const own = markOf(look, tag as Tag, isLit);
  const { fill = tag === "code" ? faded(color, QUIET) : 0, round = 0 } = own;
  return { fill, round };
};
/** In whole pixels of the page, because every browser draws those at the same place. */
export const lineBelow = ({ words }: Full, { by }: Marked): Omit<Under, "ink"> => ({
  thick: Math.max(1, Math.round((words.size * by) / 16)),
  far: Math.round((words.size * by) / 8),
});
/** It has the color of the link, also below some words in it that have one of their own. */
export const underOf: MarksKit["underOf"] = (look, { to }, ink, isLit) => {
  const own = markOf(look, "a", isLit);
  return to !== undefined && own.under
    ? { ink: own.ink ?? ink, ...lineBelow(look, own) }
    : undefined;
};
