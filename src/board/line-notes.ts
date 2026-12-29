// Note and box lookup, first-line heading matching, and `Beside` diff assembly for `tellBoard`.
import type { ActiveNote } from "#board/beside";
import type { Point } from "#board/rect";
import { type Spot, wordsSize } from "#board/rows";
import { firstLine, noteList } from "#board/split-lines";
import { type Moved, now } from "#board/stroke";
import type { Beside, Note } from "#board/wire";
import { entryAt, fits, nameIn, seek, short } from "#bones/address";
import { entries, type Entry, isSame, type Tree } from "#bones/tree";
import { bare, nearestOf } from "#bones/words";

export interface NoteBook {
  readonly spots: Spot[];
  readonly onNotes: ActiveNote[];
  readonly newId: () => string;
}

export function seedOnNotes(
  notes: Parameters<typeof noteList>[0],
  beforeTree: Tree,
  afterTree: Tree,
  mv?: Moved,
): readonly [hadOn: readonly ActiveNote[], liveOn: ActiveNote[], goneIds: readonly string[]] {
  const hadOn: ActiveNote[] = [];
  const liveOn: ActiveNote[] = [];
  const goneIds: string[] = [];
  for (const raw of noteList(notes)) {
    if (raw.at !== undefined || raw.step) {
      continue;
    }
    const next = raw.on !== undefined && mv ? { ...raw, on: now(raw.on, mv) } : raw;
    hadOn.push(next);
    const wasOnBox = raw.on !== undefined && entryAt(beforeTree, raw.on) !== undefined;
    const lostBox =
      wasOnBox && (next.on === undefined || entryAt(afterTree, next.on) === undefined);
    if (lostBox) {
      goneIds.push(raw.id);
    } else {
      liveOn.push(next);
    }
  }
  return [hadOn, liveOn, goneIds];
}

export const goneNotesBeside = (goneIds: readonly string[]): Beside =>
  goneIds.length > 0 ? { notes: goneIds.map((id) => ({ id, says: null })) } : {};

const matchesSays = (existing: string, query: string): boolean =>
  existing === query || firstLine(existing) === firstLine(query);

const mergedSays = (existing: string, query: string): string =>
  query.includes("\n") ? query : existing;

export function findWordIndex(spots: readonly Spot[], query: string): number {
  const exact = spots.findIndex((s) => s.note?.says === query);
  return exact >= 0
    ? exact
    : spots.findIndex((s) => s.note !== undefined && matchesSays(s.note.says, query));
}

export const findWord = (spots: readonly Spot[], query: string): Spot | undefined => {
  const idx = findWordIndex(spots, query);
  return idx >= 0 ? spots[idx] : undefined;
};

export function findOnNoteIndex(onNotes: readonly ActiveNote[], query: string): number {
  const exact = onNotes.findIndex((n) => n.says === query);
  return exact >= 0 ? exact : onNotes.findIndex((n) => matchesSays(n.says, query));
}

export function putWord(book: NoteBook, says: string, [x, y]: Point): Spot {
  const wIdx = findWordIndex(book.spots, says);
  if (wIdx >= 0) {
    const old = book.spots[wIdx] as Spot;
    const oldNote = old.note as ActiveNote;
    const nextSays = mergedSays(oldNote.says, says);
    const { wide, high } = wordsSize(nextSays);
    [old.x, old.y, old.wide, old.high] = [x, y, wide, high];
    old.note = { ...oldNote, says: nextSays, at: [x, y] };
    return old;
  }
  const oIdx = findOnNoteIndex(book.onNotes, says);
  const movedNote = oIdx >= 0 ? book.onNotes.splice(oIdx, 1)[0] : undefined;
  const finalSays = movedNote ? mergedSays(movedNote.says, says) : says;
  const id = movedNote?.id ?? book.newId();
  const s: Spot = {
    key: `"${id}`,
    x,
    y,
    ...wordsSize(finalSays),
    note: { id, says: finalSays, at: [x, y] },
  };
  book.spots.push(s);
  return s;
}

export function putOnNote(book: NoteBook, says: string, path: string): string {
  const oIdx = findOnNoteIndex(book.onNotes, says);
  if (oIdx >= 0) {
    const prev = book.onNotes[oIdx] as ActiveNote;
    const finalSays = mergedSays(prev.says, says);
    book.onNotes[oIdx] = { ...prev, says: finalSays, on: path };
    return finalSays;
  }
  const wIdx = findWordIndex(book.spots, says);
  const fromBoard = wIdx >= 0 ? book.spots.splice(wIdx, 1)[0]?.note : undefined;
  const finalSays = fromBoard ? mergedSays(fromBoard.says, says) : says;
  const id = fromBoard?.id ?? book.newId();
  book.onNotes.push({ id, says: finalSays, on: path });
  return finalSays;
}

export function resolveBox(tree: Tree, raw: string): readonly [Entry, string] | string {
  const clean = bare(raw).replaceAll(" > ", ".");
  const direct = seek(tree, clean);
  if (typeof direct === "object") {
    return [direct, short(tree, direct.path)];
  }
  const plain = seek(tree, bare(raw));
  if (typeof plain === "object") {
    return [plain, short(tree, plain.path)];
  }
  if (direct.includes(" fits ")) {
    return direct;
  }
  const all = entries(tree);
  const nearPath = nearestOf(
    clean,
    all.flatMap((e) => [e.path, short(tree, e.path)]),
  );
  if (nearPath !== undefined) {
    return `no box is called "${clean}". Did you mean "${nearPath}"?`;
  }
  const nearLeaf = nearestOf(nameIn(clean), [...new Set(all.map((e) => e.box.name))]);
  const [one, ...more] = nearLeaf === undefined ? [] : fits(tree, nearLeaf);
  const hint = one && more.length === 0 ? short(tree, one.path) : nearLeaf;
  return `no box is called "${clean}"${hint === undefined ? "" : `. Did you mean "${hint}"?`}`;
}

export function finishBeside(
  book: NoteBook,
  wasP: ReadonlyMap<string, Point>,
  hadW: readonly Spot[],
  hadOn: readonly ActiveNote[],
): Beside {
  const outP = diffPlaces(book.spots, wasP);
  const oldById = new Map<string, ActiveNote>([
    ...hadW.flatMap((w) => (w.note ? [[w.note.id, w.note] as const] : [])),
    ...hadOn.map((n) => [n.id, n] as const),
  ]);
  const outN = diffNotes(book, oldById);
  return { ...(outP && { places: outP }), ...(outN.length > 0 && { notes: outN }) };
}

function diffPlaces(
  spots: readonly Spot[],
  wasP: ReadonlyMap<string, Point>,
): Record<string, Point> | undefined {
  const outP: Record<string, Point> = {};
  let hasP = false;
  for (const s of spots) {
    if (!s.note) {
      const pt: Point = [s.x, s.y];
      if (!isSame(wasP.get(s.key), pt)) {
        outP[s.key] = pt;
        hasP = true;
      }
    }
  }
  return hasP ? outP : undefined;
}

function diffNotes(book: NoteBook, oldById: ReadonlyMap<string, ActiveNote>): readonly Note[] {
  const outN: Note[] = [];
  const kept = new Set<string>();
  for (const s of book.spots) {
    if (s.note) {
      kept.add(s.note.id);
      const changed = boardNoteDiff(s.note, [s.x, s.y], oldById.get(s.note.id));
      if (changed) {
        outN.push(changed);
      }
    }
  }
  for (const n of book.onNotes) {
    kept.add(n.id);
    const old = oldById.get(n.id);
    if (!old || old.at !== undefined || old.on !== n.on || old.says !== n.says) {
      const { at: _drop, ...boxNote } = n;
      outN.push(boxNote);
    }
  }
  for (const id of oldById.keys()) {
    if (!kept.has(id)) {
      outN.push({ id, says: null });
    }
  }
  return outN;
}

function boardNoteDiff(note: ActiveNote, pt: Point, old: ActiveNote | undefined): Note | undefined {
  const sameAt =
    old?.at !== undefined &&
    Math.round(old.at[0]) === pt[0] &&
    Math.round(old.at[1]) === pt[1] &&
    old.says === note.says;
  if (sameAt) {
    return undefined;
  }
  const { on: _drop, ...boardNote } = note;
  return { ...boardNote, at: pt };
}

const noteNamesOf = (book: NoteBook): readonly string[] => [
  ...new Set([
    ...book.spots.flatMap((s) => (s.note ? [firstLine(s.note.says), s.note.says] : [])),
    ...book.onNotes.flatMap((n) => [firstLine(n.says), n.says]),
  ]),
];

const pageNamesOf = (spots: readonly Spot[]): readonly string[] =>
  spots.flatMap((s) => (s.note ? [] : [s.key]));

export const missPage = (spots: readonly Spot[], n: string): string =>
  sayMiss("page is called", n, pageNamesOf(spots));

export const missWord = (book: NoteBook, q: string): string =>
  sayMiss("sentence says", q, noteNamesOf(book));

export function missQuotedSubject(book: NoteBook, q: string): string {
  const noNearWord = nearestOf(q, noteNamesOf(book)) === undefined;
  if (noNearWord && nearestOf(q, pageNamesOf(book.spots)) !== undefined) {
    return missPage(book.spots, q);
  }
  return missWord(book, q);
}

function sayMiss(what: string, val: string, all: readonly string[]): string {
  const near = nearestOf(val, all);
  return `no ${what} "${val}"${near === undefined ? "" : `. Did you mean "${near}"?`}`;
}
