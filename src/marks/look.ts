// What words look like that stand out in a text. The style sheets ask here, and so does whoever draws them, so both say the same.
import type { MarksKit, Stretch } from "#engine/marks";
import { faded } from "#skin/mix";
import type { Color, Full, Letters, Mark, Marks } from "#skin/skin";

/** Which word of a look each tag is about. */
const NAMES = { b: "bold", code: "code" } as const satisfies Readonly<Record<string, keyof Marks>>;
export type Tag = keyof typeof NAMES;
/** The tags around some words, from the outside in. */
const tagsOf = ({ isBold, isCode }: Stretch): readonly Tag[] => [
  ...(isBold ? (["b"] as const) : []),
  ...(isCode ? (["code"] as const) : []),
];

/** What a look says about them, with the size as a part of the letters around them. */
export interface Marked extends Omit<Mark, "size"> {
  readonly by: number;
}
/** So they look when nobody says it. Letters that are all equally wide look larger than others. */
const USUAL: Readonly<Record<Tag, Marked>> = {
  b: { weight: 700, by: 1 },
  code: { font: "ui-monospace, Menlo, Consolas, monospace", by: 0.9, round: 4, pad: 3 },
};
/** Without a color of its own, what lies behind code has so much of the color of its words. That works on every ground. */
export const QUIET = 0.08;
/**
 * All that is said about the words with this tag, the strongest last. A size is meant beside the letters of the page. So in a title they
 * are as much larger as that is, and a look says it only once. And bold words never get thinner than those around them.
 */
export function markOf({ marks, words }: Full, tag: Tag): Marked {
  const usual = USUAL[tag];
  const { size, ...own }: Mark = Object.assign(
    {},
    ...(marks?.all ?? []).map((one) => one[NAMES[tag]]),
  );
  const by = marks && size !== undefined ? size / marks.beside : usual.by;
  const { weight = usual.weight } = own;
  return {
    ...{ ...usual, ...own, by },
    ...(weight !== undefined && { weight: tag === "b" ? Math.max(weight, words.weight) : weight }),
  };
}

export const lettersOf: MarksKit["lettersOf"] = (look, stretch, ink) => {
  let [letters, color]: [Letters, Color] = [look.words, ink];
  for (const tag of tagsOf(stretch)) {
    const {
      by,
      font = letters.font,
      weight = letters.weight,
      ink: own = color,
    } = markOf(look, tag);
    letters = { ...letters, font, weight, size: letters.size * by };
    // Nobody types code in capitals because a title is in some.
    letters = tag === "code" ? { ...letters, caps: false } : letters;
    color = own;
  }
  return [letters, color];
};
export const patchOf: MarksKit["patchOf"] = (look, stretch, tag, ink) => {
  const tags = tagsOf(stretch);
  let color = ink;
  for (const one of tags.slice(0, tags.indexOf(tag as Tag) + 1)) {
    color = markOf(look, one).ink ?? color;
  }
  const { fill = tag === "code" ? faded(color, QUIET) : 0, round = 0 } = markOf(look, tag as Tag);
  return { fill, round };
};
