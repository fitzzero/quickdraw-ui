// Which row is still the same one after a change. The row of an item stays in its list, so there everybody knows it. But one
// can also know a row that is new where it is: it comes back while it still goes, or a long list has it in sight again. Or it
// has gone from another list in the same box. A message that one sends stands in a list of its own until a server has it, and
// then it comes in the list of all others, with the same id. So it's still the same one, and nobody sees it go and come.
import type { Item } from "#draw/needs";
import type { Part } from "#engine/given";
import { elsewhere, type Id, idOf, type List } from "#engine/list";
import type { Place, Sight } from "#engine/sights";
import type { Thing } from "#engine/slip";

/** A list before a change, with all that it had then. */
export interface Before extends Sight {
  readonly items: readonly Item[];
  readonly rows: readonly Part[];
  readonly numbers: readonly number[];
  /** How far each of them was from the beginning of the list, in pixels of the page. */
  readonly places: readonly number[];
}
/** What is left of all legs of a row. */
export type Left = readonly [by: number, much: number];
export const NOTHING: Left = [0, 0];
/** A row as one saw it: where, which one in its box, and how much of it. */
export interface Stood extends Place {
  readonly number: number;
  readonly much: number;
  readonly left: Left;
  /** Whether one saw anything of it. A row in it that is on its way can reach out of it. */
  readonly isSeen: boolean;
  /** What stood in it. Nobody knows that of a row that was far out of sight. */
  readonly things?: readonly Thing[] | undefined;
}
/** Nobody has seen it so far. */
export const NEW = { number: 0, much: 0, left: NOTHING, isSeen: false } as const;
/** The rows of each list as one saw them. */
export type Stands = Map<List, Map<Part, Stood>>;

/** So far apart are the numbers of two lists in a box. None of them is that long. */
const APART = 1e9;
/** Which row this one of a list is in its whole box. */
export const numberIn = ({ cell }: Sight, nth: number): number => cell.at * APART + nth;
export const isGone = ({ number }: Part): boolean => number < 0;
export const hasStayed = (list: List, stood: Stands): boolean =>
  list.rows.some((row) => stood.get(list)?.has(row));

/** A row that one knows, with its number in its box before and now. */
interface Numbered {
  readonly row: Part;
  readonly before: Pick<Stood, "number">;
  readonly number: number;
}
/** Two lists are so far apart that this is always right, also for one that stood before the very first one. */
const isInOther = ({ before, number }: Numbered): boolean =>
  Math.round(before.number / APART) !== Math.round(number / APART);
/**
 * Which rows of a box went elsewhere, and didn't only make room. When two change places, it's the one that rises: it has more
 * votes now, or a new message. But when one of them has gone into another list, it's that one.
 */
export function whoWent(known: readonly Numbered[]): ReadonlySet<Part> {
  const all = [...known].sort((one, other) => other.before.number - one.before.number);
  const numbers = new Map(all.map(({ row, number }) => [row, -number]));
  const stayed = all.filter((one) => !isInOther(one)).map(({ row }) => row);
  const went = new Set(elsewhere(stayed, (row) => numbers.get(row) ?? 0));
  for (const one of all.filter(isInOther)) {
    const isPast = (other: Numbered): boolean =>
      (one.before.number - other.before.number) * (one.number - other.number) < 0;
    if (all.some((other) => !went.has(other.row) && isPast(other))) {
      went.add(one.row);
    }
  }
  return went;
}

/** Hears that a row goes on as another one, in this list. */
type Heir = (row: Part, as: Part, list: List) => void;
/**
 * Finds the rows of all these lists in one box that are new where they are, and that one knows all the same. `had` are those
 * lists that had any rows before. What one saw counts before what was out of sight.
 *
 * What comes back says for a list whether everything else that is new fades in there. It does where a row has stayed. And
 * when each list that had rows still has one of them somewhere, it does in all of them, also in one that was empty.
 */
export function recognize(
  lists: readonly List[],
  had: readonly Before[],
  stood: Stands,
  goOn: Heir,
): (list: List) => boolean {
  const own = had.map(({ list }) => list);
  const [stayed, left] = [new Set(own.filter((one) => hasStayed(one, stood))), new Set<List>()];
  for (const isHidden of [false, true]) {
    for (const was of had) {
      if (passOn(was, [was.list], isHidden, stood, goOn)) {
        stayed.add(was.list);
      }
    }
    for (const was of had) {
      const others = lists.filter((list) => list !== was.list);
      if (passOn(was, others, isHidden, stood, goOn)) {
        left.add(was.list);
      }
    }
  }
  const isSame = stayed.size > 0 && own.every((list) => stayed.has(list) || left.has(list));
  return (list) => isSame || stayed.has(list);
}

/** A row that is new in its list. */
interface Fresh {
  readonly row: Part;
  readonly list: List;
}
/**
 * Gives the rows that are new in these lists all that one knows of them from this one: where one saw them, and what is left
 * of their way. In a long list, most items have no row, but everybody knows where each of them would be: those are the
 * `isHidden` ones. Says whether there was any such row.
 */
function passOn(
  was: Before,
  lists: readonly List[],
  isHidden: boolean,
  stood: Stands,
  goOn: Heir,
): boolean {
  const { list, items, placeOf } = was;
  const own = stood.get(list) ?? new Map<Part, Stood>();
  const gone = isHidden ? [] : [...own.keys()].filter(isGone);
  const hidden = isHidden && list.pitch > 0 ? items : [];
  const fresh = gone.length + hidden.length > 0 ? freshIn(lists, stood) : new Map<Id, Fresh>();
  const heirOf = (id: Id): Fresh | undefined => {
    const heir = fresh.get(id);
    // Whatever this list still has itself is another row than that.
    return heir && (heir.list === list || list.numberOf(id) < 0) ? heir : undefined;
  };
  let isAny = false;
  const give = (to: Fresh, before: Stood): void => {
    isAny = true;
    stood.set(to.list, (stood.get(to.list) ?? new Map<Part, Stood>()).set(to.row, before));
  };
  for (const row of gone) {
    const [to, before] = [heirOf(list.idOf(row) as Id), own.get(row)];
    if (to && before) {
      give(to, before);
      own.delete(row);
      goOn(row, to.row, to.list);
    }
  }
  for (const [nth, item] of fresh.size > 0 ? hidden.entries() : []) {
    const to = heirOf(idOf(item));
    if (to) {
      const place = placeOf(to.row, nth * list.pitch);
      give(to, { ...NEW, ...place, number: numberIn(was, nth), much: 1 });
    }
  }
  return isAny;
}
/** All that are new in these lists, by their ids. When two of them have the same one, nobody can say which is meant. */
function freshIn(lists: readonly List[], stood: Stands): ReadonlyMap<Id, Fresh> {
  const [all, twice] = [new Map<Id, Fresh>(), new Set<Id>()];
  for (const list of lists) {
    const known = stood.get(list);
    for (const row of list.rows.filter((one) => !known?.has(one))) {
      const id = list.idOf(row) as Id;
      if (all.has(id)) {
        twice.add(id);
      }
      all.set(id, { row, list });
    }
  }
  twice.forEach((id) => all.delete(id));
  return all;
}
