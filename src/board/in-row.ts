// Several pages side by side, as `line up` puts them for an agent.
import { idIn } from "#board/at-once";
import { type Spot, wordsSize } from "#board/rows";
import { arrowGapsOf, layRow, WORD_X } from "#board/settle";
import { type Lying, type On, placed, takes } from "#board/several";
import { freeNearFor } from "#board/view";
import type { Beside } from "#board/wire";

/** From one sentence to the next one below it. */
const NEXT_WORDS = 16;
/**
 * Side by side from now on, in the order in which they lie now, with their upper edges in line. So `line up` does it for an
 * agent. The first page stays where it is, or goes as near to that as there is room for all of them. A sentence stands
 * before them as the heading. Nothing comes back when there is no page among them, or when they lie like that already.
 */
export function inRow(
  { shown, notes }: On,
  all: readonly Lying[],
  names: readonly string[],
): Beside | undefined {
  const isOne = (one: Lying): boolean => names.includes(one.name);
  const own = all.filter(isOne).sort((one, two) => one.x - two.x || one.y - two.y);
  const pages = own.flatMap(({ name, isWords: isSaid, ...rect }): readonly Spot[] =>
    isSaid ? [] : [{ key: name, ...rect }],
  );
  const [first] = pages;
  if (!first) {
    return undefined;
  }
  const [left, top] = [Math.round(first.x), Math.round(first.y)];
  layRow(pages, [left, top], arrowGapsOf(shown));
  const words = own.filter((one) => one.isWords);
  // Letters aren't as wide everywhere. So they get as much room as an agent gives them, or more if they need it.
  const widest = words.reduce((most, { name, wide }) => {
    const says = notes.get(idIn(name))?.says ?? "";
    return Math.max(most, wide, wordsSize(says).wide);
  }, 0);
  let y = top;
  const heads = words.map((one): Lying => {
    const at = { ...one, x: left - WORD_X - widest, y };
    y += one.high + NEXT_WORDS;
    return at;
  });
  const laid = freeNearFor(
    [
      ...pages.map(({ key, x, y: at, wide, high }) => ({ name: key, x, y: at, wide, high })),
      ...heads,
    ],
    all.filter((one) => !isOne(one)).map(takes),
  ).map((one) => ({ ...one, x: Math.round(one.x), y: Math.round(one.y) }));
  const isSame = laid.every(({ name, x, y: at }) =>
    own.some((one) => one.name === name && isNear(one.x, x) && isNear(one.y, at)),
  );
  return isSame ? undefined : placed(notes, laid);
}
const isNear = (one: number, two: number): boolean => Math.abs(one - two) < 0.51;
