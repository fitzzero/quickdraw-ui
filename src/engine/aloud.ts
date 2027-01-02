// What somebody hears without having asked, because they can't see it come: a note on top of a page, such as "Message sent",
// what others write in a chat, and what is wrong with a field. Every player asks here what that is, and says it in its own way.
import { isFilled, isMistake, isUsed } from "#bones/tree";
import type { Item } from "#draw/needs";
import { handsOf, isOff, type Part } from "#engine/given";
import { heardName, isMute, isSpoken } from "#engine/heard";
import { idOf, type List } from "#engine/list";
import { canLift, type Cell, type Cells, isInHanging, isLifted, isRowList } from "#engine/page";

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

/** A note or a transient button whose words are read out once to a screen reader. */
export interface SpokenNote {
  readonly part: Part;
  readonly at: number;
  readonly words: readonly Words[];
}
/** A visible overlay, lifted row, or button with an `onRead` callback and its reading duration. */
export interface ReadSpot {
  readonly part: Part;
  readonly at: number;
  readonly words: string;
  readonly letters: number;
  readonly hasPress: boolean;
  readonly time: number;
  readonly isNote: boolean;
}

/** How long somebody needs to read these words, in milliseconds. With something to press inside, at least twenty seconds. */
export const readTime = (letters: number, hasPress: boolean): number => {
  const time = 3000 + letters * 60;
  return hasPress ? Math.max(20_000, time) : time;
};

const hasOnRead = (part: Part, at: number): boolean =>
  typeof handsOf(part.given[at]).onRead === "function";
const isOverlay = (cell: Cell): boolean =>
  isLifted(cell) && !cell.isDialog && !cell.isMenu && !cell.isOptions;
const isNoteCell = (cell: Cell): boolean =>
  isOverlay(cell) && !(cell.box.kind === "button" && !cell.holds);
const canHoldRead = ({ cells }: Cells): boolean =>
  cells.some(
    (cell) =>
      cell.box.kind === "button" ||
      isLifted(cell) ||
      (cell.rows !== undefined && canHoldRead(cell.rows)),
  );

/** Whether any visible box on the page or in its lists has an `onRead` function right now. */
export const hasReadIn = (part: Part, listAt: ListAt): boolean =>
  part.hasRead === true ||
  part.list.cells.some(
    (cell) =>
      cell.rows !== undefined &&
      part.isThere[cell.at] === true &&
      (isLifted(cell) || canHoldRead(cell.rows)) &&
      rowsAt(part, listAt, cell).some((row) => hasReadIn(row, listAt)),
  );

/** Every visible note root on the page: single lifted notes and rows of lifted lists. */
export function* noteRootsIn(
  part: Part,
  listAt: ListAt,
): Generator<readonly [part: Part, at: number]> {
  const { cells } = part.list;
  for (let at = 0; at < cells.length; ) {
    const cell = cells[at] as Cell;
    if (part.isThere[at] !== true) {
      at = cell.end;
      continue;
    }
    const { rows } = cell;
    if (isNoteCell(cell)) {
      yield* rows ? rowsAt(part, listAt, cell).map((row) => [row, 0] as const) : [[part, at]];
    }
    if (rows && canLift(rows)) {
      for (const row of rowsAt(part, listAt, cell)) {
        yield* noteRootsIn(row, listAt);
      }
    }
    at += 1;
  }
}

function buttonWords(part: Part, listAt: ListAt, cell: Cell): readonly Words[] {
  const { at, holds } = cell;
  if (holds) {
    const inside = [...wordsIn(part, listAt, at, true)];
    if (inside.length > 0) {
      return inside;
    }
  }
  const { called } = handsOf(part.given[at]);
  const own = part.words[at] ?? "";
  const spoken =
    !holds && isSpoken(called)
      ? (called as string)
      : !holds && isSpoken(own)
        ? own
        : heardName(part, cell);
  return spoken.trim() === "" ? [] : [[`${at}`, spoken, part, at]];
}

function* spokenInRows(
  part: Part,
  listAt: ListAt,
  cell: Cell,
  lifted: boolean,
): Generator<SpokenNote> {
  const { rows } = cell;
  if (!rows) {
    return;
  }
  const mayLift = canLift(rows);
  if (!lifted && !mayLift && !canHoldRead(rows)) {
    return;
  }
  for (const row of rowsAt(part, listAt, cell)) {
    if (lifted && !isChoice(row) && saysWord(row, listAt, 0) && !isBusy(row, listAt, 0)) {
      yield { part: row, at: 0, words: [...wordsIn(row, listAt, 0, true)] };
    } else if (mayLift || hasReadIn(row, listAt)) {
      yield* spokenNotesIn(row, listAt);
    }
  }
}

/** The notes on a page right now, and transient buttons with `onRead` outside those notes. */
export function* spokenNotesIn(part: Part, listAt: ListAt): Generator<SpokenNote> {
  const { cells } = part.list;
  for (let at = 0; at < cells.length; ) {
    const cell = cells[at] as Cell;
    if (part.isThere[at] !== true) {
      at = cell.end;
      continue;
    }
    const plain = isOverlay(cell);
    if (cell.rows) {
      yield* spokenInRows(part, listAt, cell, plain);
    } else if (plain && saysWord(part, listAt, at) && !isBusy(part, listAt, at)) {
      yield { part, at, words: [...wordsIn(part, listAt, at, true)] };
      at = cell.end;
      continue;
    } else if (part.hasRead === true && cell.box.kind === "button" && hasOnRead(part, at)) {
      const words = buttonWords(part, listAt, cell);
      if (words.length > 0) {
        yield { part, at, words };
      }
    }
    at += 1;
  }
}

/** The notes on a page right now, each with all its words. Where a whole list lies on top, each of its rows is one. */
export function* notesIn(part: Part, listAt: ListAt): Generator<readonly Words[]> {
  for (const { words } of spokenNotesIn(part, listAt)) {
    yield words;
  }
}

function isPressableCell(part: Part, kid: Cell, isChild: boolean, countRoot: boolean): boolean {
  const given = part.given[kid.at];
  if (part.marks[kid.at]?.hasLinks === true) {
    return true;
  }
  if (isOff(kid, given)) {
    return false;
  }
  const allows = isChild || (countRoot && (kid.holds || kid.box.kind !== "button"));
  return (
    ((isChild || countRoot) && isUsed(kid.box.kind)) ||
    (allows && typeof handsOf(given).onPress === "function")
  );
}

function hasPressable(part: Part, listAt: ListAt, start: number, countRoot: boolean): boolean {
  const { cells } = part.list;
  const end = cells[start]?.end ?? 0;
  for (let at = start; at < end; ) {
    const kid = cells[at] as Cell;
    if (part.isThere[at] !== true || (at > start && isLifted(kid))) {
      at = kid.end;
      continue;
    }
    if (
      isPressableCell(part, kid, at > start, countRoot) ||
      (kid.rows && rowsAt(part, listAt, kid).some((r) => hasPressable(r, listAt, 0, true)))
    ) {
      return true;
    }
    at += 1;
  }
  return false;
}

function readSpotOf(
  part: Part,
  listAt: ListAt,
  cell: Cell,
  isNote: boolean,
  see?: (one: Words) => string,
): ReadSpot {
  const plainButton = cell.box.kind === "button" && !cell.holds;
  const raw = plainButton
    ? buttonWords(part, listAt, cell)
    : [...wordsIn(part, listAt, cell.at, true)];
  const spoken = raw.map((one) => (see ? see(one) : one[1]).trim()).filter(Boolean);
  const letters = spoken.reduce((sum, one) => sum + one.length, 0);
  const hasPress = plainButton ? false : hasPressable(part, listAt, cell.at, isNote);
  return {
    part,
    at: cell.at,
    words: sentenceOf(spoken),
    letters,
    hasPress,
    time: readTime(letters, hasPress),
    isNote,
  };
}

function* readsInRows(
  part: Part,
  listAt: ListAt,
  cell: Cell,
  see?: (one: Words) => string,
): Generator<ReadSpot> {
  const lifted = isLifted(cell);
  if (!cell.rows || (!lifted && !canHoldRead(cell.rows))) {
    return;
  }
  const note = isNoteCell(cell);
  for (const row of rowsAt(part, listAt, cell)) {
    if (!hasReadIn(row, listAt)) {
      continue;
    }
    const root = row.list.cells[0];
    if (lifted && root && hasOnRead(row, 0)) {
      yield readSpotOf(row, listAt, root, note, see);
      yield* walkReads(row, listAt, see, 1);
    } else {
      yield* walkReads(row, listAt, see, 0);
    }
  }
}

function* walkReads(
  part: Part,
  listAt: ListAt,
  see: ((one: Words) => string) | undefined,
  from: number,
): Generator<ReadSpot> {
  const { cells } = part.list;
  for (let at = from; at < cells.length; ) {
    const cell = cells[at] as Cell;
    if (part.isThere[at] !== true) {
      at = cell.end;
      continue;
    }
    if (cell.rows) {
      yield* readsInRows(part, listAt, cell, see);
    } else if (
      part.hasRead === true &&
      hasOnRead(part, at) &&
      (isLifted(cell) || cell.box.kind === "button")
    ) {
      yield readSpotOf(part, listAt, cell, isNoteCell(cell), see);
    }
    at += 1;
  }
}

/** Every visible overlay, lifted row, and button with an `onRead` function right now, along with its reading time. */
export function* readsIn(
  part: Part,
  listAt: ListAt,
  see?: (one: Words) => string,
): Generator<ReadSpot> {
  if (hasReadIn(part, listAt)) {
    yield* walkReads(part, listAt, see, 0);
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
