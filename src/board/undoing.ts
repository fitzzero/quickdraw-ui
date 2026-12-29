// A stroke that takes another one back, as a room looks at it. What was there before can always come back, as long as the room
// still keeps the stroke that took it away: no clock counts then, and the board may be as large as it was.
import { MAX_CHANGES } from "#board/check";
import { backOf, mapChange, type Moved, now } from "#board/follow";
import { type BoardSize, followSize } from "#board/limits";
import type { Own } from "#board/room-follow";
import type { Sent } from "#board/wire";
import type { Change, Did } from "#bones/act";
import { isSame } from "#bones/tree";

/** A neighbor can be gone by now. Then a box comes back at another place among the others. */
const placeless = (one: Change): object => {
  const { place: _place, ...others } = one as Change & { readonly place?: unknown };
  return others;
};
/**
 * Whether each of these changes is one that takes `one` back, in that order. Some can be missing, because somebody else has
 * worked on a box since then. `since` are the strokes after it that whoever sends this has known.
 */
function isBackOf(
  changes: readonly Change[],
  one: { readonly did: readonly Did[] },
  since: readonly { readonly moved: Moved }[],
): boolean {
  // Thousands of arrows can go from the same few boxes. So each address is followed only once.
  const known = new Map<string, string>();
  const nowAt = (address: string): string => {
    const to = known.get(address) ?? since.reduce((so, { moved }) => now(so, moved), address);
    known.set(address, to);
    return to;
  };
  const all = backOf(one);
  let at = 0;
  return changes.every((wanted) => {
    while (at < all.length) {
      const back = mapChange(all[at++] as Change, nowAt);
      if (isSame(placeless(back), placeless(wanted))) {
        return true;
      }
    }
    return false;
  });
}

interface Undoing {
  /** The stroke that this one takes back, when it does nothing else and nobody has done so yet. */
  readonly back?: Own;
  readonly wrong?: string;
}
/** What the room still knows of the stroke that this one says it takes back. */
export function undoingOf(kept: readonly Own[], { page, undoes, changes, at }: Sent): Undoing {
  const mine = undoes === undefined ? [] : kept.filter(({ stroke }) => stroke.page === page);
  const one = mine.find(({ stroke }) => stroke.id === undoes);
  if (!one) {
    // It can be from before this run. Then nobody knows what takes it back, and this is a stroke like any other.
    return {};
  }
  const since = kept.filter(({ stroke: { n } }) => n > one.stroke.n && n <= at);
  if (!mine.some(({ stroke }) => stroke.undoes === undoes) && isBackOf(changes, one, since)) {
    return { back: one };
  }
  return changes.length > MAX_CHANGES
    ? { wrong: `changes must be a list of at most ${MAX_CHANGES} changes` }
    : {};
}
/** How large the board was before that stroke, by the names that its pages have after the last changes. */
export const sizeBefore = (one: Own, kept: readonly Own[], last: Moved): BoardSize =>
  [...kept.filter(({ stroke }) => stroke.n >= one.stroke.n), { moved: last }].reduce(
    (size, { moved }) => followSize(size, moved),
    one.size,
  );
