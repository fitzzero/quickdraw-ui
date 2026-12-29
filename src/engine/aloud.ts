// What somebody hears without having asked, because they can't see it come: a note on top of a page, such as "Message sent",
// and what others write in a chat. Every player asks here what that is, and says it in its own way.
import { isUsed } from "#bones/tree";
import { handsOf, type Part } from "#engine/given";
import { isMute, isSpoken } from "#engine/heard";
import { idOf, type List } from "#engine/list";
import { type Cell, isInHanging, isLifted } from "#engine/page";

/** Whoever runs a page has its lists. */
export type ListAt = (part: Part, at: number) => List | undefined;
/** The words of a box, and a name that this has for as long as it's there. */
export type Words = readonly [name: string, words: string];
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
      yield [name, part.words[at] ?? ""];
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
 */
export function addedTo(before: string, now: string): string {
  const start = before.replace(/(…|\.{3})$/, "");
  const isOpen = start !== before;
  const added = now.startsWith(start) ? now.slice(start.length) : isOpen ? now : "";
  return now === before || /^[\s.…]*$/.test(added) ? "" : added;
}

/** The notes on a page right now, each with all its words. Where a whole list lies on top, each of its rows is one. */
export function* notesIn(part: Part, listAt: ListAt): Generator<string> {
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
        yield sentenceOf([...wordsIn(one, listAt, start, true)].map(([, words]) => words));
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
/** Whether somebody can do more there than press one thing or another: type, scroll, or choose from many. */
function isBusy(part: Part, listAt: ListAt, start: number): boolean {
  const inside = cellsIn(part, start);
  const isMore = ({ box: { kind, scrolls } }: Cell): boolean =>
    kind === "field" || kind === "toggle" || scrolls !== undefined;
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

/** An item that has come into a list. Its row may not be there: in a long list, only those are that one sees. */
export interface Come {
  readonly part: Part;
  readonly at: number;
  readonly list: List;
  readonly number: number;
}
/** What has come into the lists that open at their end, as a chat does, with the last change of a page. */
export function* newsIn(part: Part, listAt: ListAt, isInside = false): Generator<Come> {
  for (const cell of part.list.cells) {
    const { at, rows } = cell;
    const list = rows && listAt(part, at);
    if (!list) {
      continue;
    }
    const isChat = isInside || isInHanging(part.list, cell);
    const news = isChat
      ? list.news.filter((number) => !hasComeOver(part, listAt, cell, number))
      : [];
    yield* news.map((number) => ({ part, at, list, number }));
    // The messages of one day can be a list in the row of that day.
    for (const row of rows.cells.some((one) => one.rows) ? list.rows : []) {
      yield* news.includes(row.number) ? [] : newsIn(row, listAt, isChat);
    }
  }
}
/** All lists in the same box belong together. */
export const besideOf = (part: Part, listAt: ListAt, { up }: Cell): readonly List[] =>
  part.list.cells.flatMap((one) => (one.up === up && one.rows && listAt(part, one.at)) || []);
/** Whether it stood in another list before, as a message does until a server has it. Then it's still the same. */
function hasComeOver(part: Part, listAt: ListAt, cell: Cell, number: number): boolean {
  const item = listAt(part, cell.at)?.all[number];
  return (
    item !== undefined && besideOf(part, listAt, cell).some((list) => list.hasLost(idOf(item)))
  );
}
