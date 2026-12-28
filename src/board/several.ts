// What a hand does with several at once: it puts all of them somewhere else, deletes them, or copies them. Each is one
// stroke, so it's also one step to take back.
import { idIn, isWords, wordsCalled } from "#board/at-once";
import type { ActiveNote } from "#board/beside";
import { copiesOf } from "#board/copy-of";
import type { Gone } from "#board/gone";
import { goneBy, goneTogether } from "#board/gone-together";
import type { Point } from "#board/rect";
import { type Going, PAGE_GAP, type Taken, WORDS_GAP } from "#board/view";
import type { Beside } from "#board/wire";
import type { Change } from "#bones/act";
import type { Tree } from "#bones/tree";

export * from "#board/at-once";

/** What is on a board, by the names that one selects it by. A sentence has a mark before its number. */
export interface On {
  readonly shown: Tree;
  readonly notes: ReadonlyMap<string, ActiveNote>;
}
/** A page or a sentence where one sees it. */
export interface Lying extends Going {
  readonly name: string;
}
/** How far away from it a page has to stay. */
export const takes = (one: Lying): Taken => ({ ...one, gap: one.isWords ? WORDS_GAP : PAGE_GAP });

/** Without anything in it, there is nothing to say beside the changes. */
function besideOf(
  places: NonNullable<Beside["places"]>,
  notes: NonNullable<Beside["notes"]>,
): Beside | undefined {
  const [hasPlaces, hasNotes] = [Object.keys(places).length > 0, notes.length > 0];
  return hasPlaces || hasNotes
    ? { ...(hasPlaces && { places }), ...(hasNotes && { notes }) }
    : undefined;
}

/** The same ones, once the first of them is there. By whole pixels, or they wouldn't lie to each other just as before. */
export function movedAlong(all: readonly Lying[], [to]: readonly Lying[]): readonly Lying[] {
  const [first, ...more] = all;
  if (!first || !to) {
    return all;
  }
  const by = [to.x - first.x, to.y - first.y].map((far) =>
    more.length > 0 ? Math.round(far) : far,
  );
  const [across = 0, down = 0] = by;
  return all.map((one) => ({ ...one, x: one.x + across, y: one.y + down }));
}
/** All of these lie there from now on. */
export function placed(notes: On["notes"], all: readonly Lying[]): Beside | undefined {
  const pages = all.filter((one) => !one.isWords);
  const said = all.flatMap(({ name, isWords: isSaid, x, y }) => {
    const note = isSaid ? notes.get(idIn(name)) : undefined;
    return note ? [{ ...note, at: [x, y] as const }] : [];
  });
  return besideOf(Object.fromEntries(pages.map(({ name, x, y }) => [name, [x, y] as const])), said);
}

export interface AllGone extends Gone {
  readonly beside: Beside | undefined;
}
/**
 * Deletes all of these. A page takes its place along, and every box what has been said at it. So all of it comes back
 * together, whatever has got that name meanwhile.
 */
export function goneAll({ shown, notes }: On, names: readonly string[]): AllGone {
  const paths = names.filter((name) => !isWords(name));
  const all = goneTogether(shown, paths);
  const isGone = goneBy(shown, all.changes);
  const pages = paths.filter((path) => !path.includes("."));
  const said = [...notes.values()].filter(
    ({ id, on = "" }) => names.includes(wordsCalled(id)) || isGone(on),
  );
  return {
    ...all,
    beside: besideOf(
      Object.fromEntries(pages.map((page) => [page, null])),
      said.map(({ id }) => ({ id, says: null })),
    ),
  };
}

export interface AllCopied {
  readonly changes: readonly Change[];
  readonly beside: Beside | undefined;
  /** What the new ones are called. */
  readonly names: readonly string[];
}
/** The same ones once more. `spots` says where the copies of pages and sentences go, by the names of the first ones. */
export function copyAll(
  { shown, notes }: On,
  names: readonly string[],
  spots: readonly Lying[],
  newId: () => string,
): AllCopied {
  const { changes, boxes } = copiesOf(
    shown,
    names.filter((name) => !isWords(name)),
  );
  const places: Record<string, Point> = {};
  const said: { id: string; says: string; at: Point }[] = [];
  for (const { name, x, y } of spots) {
    const [page, note] = [boxes.get(name), isWords(name) ? notes.get(idIn(name)) : undefined];
    if (page !== undefined) {
      places[page] = [x, y];
    } else if (note) {
      said.push({ id: newId(), says: note.says, at: [x, y] });
    }
  }
  return {
    changes,
    beside: besideOf(places, said),
    names: [...boxes.values(), ...said.map(({ id }) => wordsCalled(id))],
  };
}
