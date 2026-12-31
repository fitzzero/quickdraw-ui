// What somebody hears without having asked, because they can't see it come: a note on top of a page, such as "Message sent",
// what others write in a chat, and what is wrong with a field. Every player asks here what that is, and says it in its own way.
import { isFilled, isMistake, isUsed } from "#bones/tree";
import type { Item } from "#draw/needs";
import { handsOf, type Part } from "#engine/given";
import { isMute, isSpoken } from "#engine/heard";
import { idOf, type List } from "#engine/list";
import { type Cell, isInHanging, isLifted, isRowList } from "#engine/page";

/** Whoever runs a page has its lists. */
export type ListAt = (part: Part, at: number) => List | undefined;
/** The words of a box, a name that this has for as long as it's there, and where it is. */
export type Words = readonly [name: string, words: string, part: Part, at: number];
/** With more things to press than that, it's something to choose from. */
const FEW = 2;

/**
 * All that one hears of a box and of what is in it, in this order. What somebody can press only says something in a note: that
 * is gone soon, and in a chat, each message would have the same ones.
 */
export function* wordsIn(
  part: Part,
  listAt: ListAt,
  start = 0,
  inNote = false,
  home = "",
): Generator<Words> {
  const { cells } = part.list;
  const { end = 0 } = cells[start] ?? {};
  for (let at = start; at < end; ) {
    const cell = cells[at] as Cell;
    const isHeard = part.isThere[at] === true && !isMute(part, cell);
    if (!isHeard || (at > start && isLifted(cell))) {
      at = cell.end;
      continue;
    }
    const name = `${home}${at}`;
    for (const row of rowsAt(part, listAt, cell)) {
      const id = listAt(part, at)?.idOf(row);
      yield* wordsIn(row, listAt, 0, inNote, `${name}/${id}/`);
    }
    if (saysOwn(part, cell, inNote)) {
      yield [name, part.words[at] ?? "", part, at];
    }
    at += 1;
  }
}
const rowsAt = (part: Part, listAt: ListAt, { at, rows }: Cell): readonly Part[] =>
  (rows && listAt(part, at)?.rows) ?? [];
/** Whether a box has words of its own, and whether they count. */
function saysOwn({ words }: Part, { at, box, holds, rows }: Cell, inNote: boolean): boolean {
  const own = words[at] ?? "";
  const isMeant = isUsed(box.kind) ? inNote && isSpoken(own) : own.trim() !== "";
  return isMeant && !holds && !rows;
}
/** Words one after another, each with a short stop behind it. Some have one of their own. */
export const sentenceOf = (all: Iterable<string>): string =>
  [...all]
    .map((words) => words.trim())
    .reduce(
      (said, words) => (said ? `${said}${/[\p{L}\p{N}]$/u.test(said) ? "," : ""} ${words}` : words),
      "",
    );

/**
 * What somebody has added to these words, for whoever has heard them already. With "…" at their end, something was still to
 * come: what stands there now can also begin anew, as an answer does in the place of "Thinking…". Any other change, such as
 * that of its time, says nothing new.
 *
 * `hasGrown` says that somebody has typed on, or a server has. Of a mark that only ends now, one has heard the beginning, such as a
 * "`" that isn't there any more. Then all counts from there on.
 */
export function addedTo(before: string, now: string, hasGrown = false): string {
  const start = before.replace(/(…|\.{3})$/, "");
  const isOpen = start !== before;
  let from = now.startsWith(start) ? start.length : isOpen ? 0 : now.length;
  if (hasGrown && from === now.length) {
    from = 0;
    while (from < now.length && now[from] === before[from]) {
      from++;
    }
  }
  const added = now.slice(from);
  return now === before || /^[\s.…]*$/.test(added) ? "" : added;
}

/** The notes on a page right now, each with all its words. Where a whole list lies on top, each of its rows is one. */
export function* notesIn(part: Part, listAt: ListAt): Generator<readonly Words[]> {
  for (const cell of part.list.cells) {
    const { at, rows } = cell;
    if (!isLifted(cell) || cell.isDialog || cell.isMenu || part.isThere[at] !== true) {
      continue;
    }
    const all = rows
      ? rowsAt(part, listAt, cell).flatMap((row) => (isChoice(row) ? [] : [[row, 0] as const]))
      : ([[part, at]] as const);
    for (const [one, start] of all) {
      if (saysWord(one, listAt, start) && !isBusy(one, listAt, start)) {
        yield [...wordsIn(one, listAt, start, true)];
      }
    }
  }
}
const cellsIn = ({ list: { cells }, isThere }: Part, start: number): readonly Cell[] =>
  cells.slice(start, cells[start]?.end).filter(({ at }) => isThere[at]);
/** Whether a text or a title in it says something. A number alone says nothing to somebody who can't see where it stands. */
function saysWord(part: Part, listAt: ListAt, start: number): boolean {
  const hasWord = ({ at, box: { kind } }: Cell): boolean =>
    (kind === "text" || kind === "title") && isSpoken(part.words[at]?.replaceAll(/\p{N}/gu, ""));
  return cellsIn(part, start).some(
    (cell) => hasWord(cell) || rowsAt(part, listAt, cell).some((row) => saysWord(row, listAt, 0)),
  );
}
/**
 * Whether somebody can do more there than press one thing or another: type, scroll, or choose from many. And words that code
 * places belong to what it draws, such as the times of a chart. They change with each move of a hand.
 */
function isBusy(part: Part, listAt: ListAt, start: number): boolean {
  const inside = cellsIn(part, start);
  const isMore = ({ box: { kind, scrolls, placed } }: Cell): boolean =>
    isFilled(kind) || scrolls !== undefined || placed === true;
  const buttons = inside.filter(({ at, box }) => isUsed(box.kind) && isSpoken(part.words[at]));
  const rows = inside.flatMap((cell) => rowsAt(part, listAt, cell));
  return (
    buttons.length > FEW ||
    inside.some(isMore) ||
    rows.some((row) => isChoice(row) || isBusy(row, listAt, 0))
  );
}
/** Whether one can press a whole row. */
const isChoice = ({ list, given }: Part): boolean =>
  isUsed(list.cells[0]?.box.kind) || typeof handsOf(given[0]).onPress === "function";

/** What is wrong with the fields of a page and of its rows right now, part by part. */
export function* mistakesIn(
  part: Part,
  listAt: ListAt,
): Generator<readonly [part: Part, all: readonly Words[]]> {
  const { list, isThere, words, key } = part;
  const all = list.cells.filter(({ at, box }) => isThere[at] === true && isMistake(box));
  yield [part, all.map(({ at }): Words => [`${key} ${at}`, words[at] ?? "", part, at])];
  for (const cell of list.cells.filter(({ rows }) => rows?.hasMistakes)) {
    for (const row of rowsAt(part, listAt, cell)) {
      yield* mistakesIn(row, listAt);
    }
  }
}

/** An item that has come into a list. Its row may not be there: in a long list, only those are that one sees. */
export interface Come {
  readonly part: Part;
  readonly at: number;
  readonly list: List;
  readonly number: number;
}
/** What each list held when somebody looked last. */
export type Held = WeakMap<List, readonly Item[]>;
/**
 * What has come into the lists that open at their end, as a chat does, since somebody looked last. The first look at a list only
 * says what it holds. A row runs again only when its item is another one, so no list can say by itself whether that was now.
 */
export function newsIn(part: Part, listAt: ListAt, held: Held, isInside = false): readonly Come[] {
  const lists = part.list.cells.flatMap((cell) => {
    const list = isRowList(cell) ? listAt(part, cell.at) : undefined;
    return list ? [{ cell, list, before: held.get(list) }] : [];
  });
  const found = lists.flatMap(({ cell, list, before }): readonly Come[] => {
    const { at, up, rows } = cell;
    const isChat = isInside || isInHanging(part.list, cell);
    // All lists in the same box belong together. A message can only have come over from another one, once a server has it.
    const beside = (): readonly Item[] =>
      lists.flatMap((one) => (one.cell.up === up ? (one.before ?? []) : []));
    const isOther = isChat && before !== undefined && before !== list.all;
    const news = isOther ? newOnes(list.all, before, beside()) : [];
    // The messages of one day can be a list in the row of that day.
    const inside = rows?.cells.some(isRowList) ? list.rows : [];
    return [
      ...news.map((number) => ({ part, at, list, number })),
      ...inside.flatMap((row) => newsIn(row, listAt, held, isChat)),
    ];
  });
  for (const { list } of lists) {
    held.set(list, list.all);
  }
  return found;
}
/**
 * The numbers of those that are new and stand behind one from before. Whatever stands before all of them is older. Without any
 * of them, it's another list, or it has only been loaded now. But a single one can also be the first that somebody writes.
 */
function newOnes(
  all: readonly Item[],
  before: readonly Item[],
  beside: readonly Item[],
): readonly number[] {
  const [own, known] = [new Set(before.map(idOf)), new Set(beside.map(idOf))];
  const first = all.findIndex((item) => own.has(idOf(item)));
  if (first < 0 && (before.length > 0 || all.length !== 1)) {
    return [];
  }
  return all.flatMap((item, number) => (number > first && !known.has(idOf(item)) ? [number] : []));
}
/** All lists in the same box. */
export const besideOf = (part: Part, listAt: ListAt, { up }: Cell): readonly List[] =>
  part.list.cells.flatMap((one) => (one.up === up && isRowList(one) && listAt(part, one.at)) || []);
