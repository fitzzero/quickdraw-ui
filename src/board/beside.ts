// Places, remarks, and shared undo planning over one ordered stroke timeline (`Room` and `Copy`
// both use it).
import { arrange } from "#board/arrange";
import { MAX_PLACES } from "#board/check";
import { followNote, mapNote, type Moved, now, onlyThere } from "#board/follow";
import { nowSince, type StepSince } from "#board/since";
import { takeBack } from "#board/stroke";
import type { Beside, Note, Who } from "#board/wire";
import type { Change, Did } from "#bones/act";
import { around, entryAt, isIn } from "#bones/address";
import { change } from "#bones/change";
import { isSame, type Tree } from "#bones/tree";

export interface HistoryEntry extends StepSince {
  readonly id: string;
  readonly page: string;
  readonly did: readonly Did[];
  readonly moved: Moved;
  readonly beside?: Beside;
  readonly besideBack?: Beside;
  readonly undoes?: string;
  readonly kind?: "undo" | "redo";
}

export type ActiveNote = Note & { readonly says: string };

export function makeHistoryEntry(
  id: string,
  page: string,
  did: readonly Did[],
  moved: Moved,
  beside?: Beside,
  besideBack?: Beside,
  undoes?: string,
  kind?: "undo" | "redo",
): HistoryEntry {
  return {
    id,
    page,
    did,
    moved,
    ...(beside && { beside }),
    ...(besideBack && { besideBack }),
    ...(undoes !== undefined && { undoes }),
    ...(kind && { kind }),
  };
}

export function copyBesideMaps(
  fromPlaces: ReadonlyMap<string, readonly [number, number]>,
  fromNotes: ReadonlyMap<string, ActiveNote>,
  toPlaces: Map<string, readonly [number, number]>,
  toNotes: Map<string, ActiveNote>,
): void {
  toPlaces.clear();
  for (const [path, place] of fromPlaces) {
    toPlaces.set(path, place);
  }
  toNotes.clear();
  for (const [id, note] of fromNotes) {
    toNotes.set(id, note);
  }
}

/** Whether `beside` places at least one page or sentence on the board. */
export const givesPlace = (beside: Beside | undefined): boolean =>
  Object.values(beside?.places ?? {}).some((at) => at !== null) ||
  (beside?.notes?.some((note) => note.says !== null && note.at !== undefined) ?? false);

function defaultPlaces(
  tree: Tree,
  places: ReadonlyMap<string, readonly [number, number]>,
  notes: ReadonlyMap<string, ActiveNote>,
): ReadonlyMap<string, readonly [number, number]> {
  const known = new Map(places);
  const words = [...notes.values()].flatMap(({ id, at }) => {
    if (!at) {
      return [];
    }
    known.set(`"${id}`, at);
    return [{ name: `"${id}`, wide: 24, high: 30, isWords: true as const }];
  });
  const pages = tree.boxes.map(
    ({ name, kind, wide = 390, high = kind === "screen" ? 844 : 0 }) => ({ name, wide, high }),
  );
  return arrange([...pages, ...words], known);
}

/**
 * When a stroke gives a place to one page or sentence, gives every unplaced page the place where
 * one has seen it so far, so nothing else on the board jumps.
 */
export function withUnplaced(
  before: Tree,
  places: ReadonlyMap<string, readonly [number, number]>,
  beside: Beside | undefined,
  seen: ReadonlyMap<string, readonly [number, number]> | undefined,
): Beside | undefined {
  if (!beside || !seen || !givesPlace(beside)) {
    return beside;
  }
  const given = beside.places ?? {};
  const missing = before.boxes.filter(({ name }) => !places.has(name) && !(name in given));
  if (missing.length === 0 || Object.keys(given).length + missing.length > MAX_PLACES) {
    return beside;
  }
  const filled = Object.fromEntries(
    missing.map(({ name }) => [name, seen.get(name) ?? ([0, 0] as const)]),
  );
  return { ...beside, places: { ...filled, ...given } };
}

function spotsBefore(
  given: NonNullable<Beside["places"]>,
  places: ReadonlyMap<string, readonly [number, number]>,
  notes: ReadonlyMap<string, ActiveNote>,
  before: Tree | undefined,
  seen: ReadonlyMap<string, readonly [number, number]> | undefined,
): ReadonlyMap<string, readonly [number, number]> | undefined {
  if (!before || before.boxes.length === 0) {
    return undefined;
  }
  const allPlaced =
    seen !== undefined ||
    before.boxes.every(({ name }) => places.has(name) || (given[name] ?? null) !== null);
  const hasNewAnchor = before.boxes.some(
    ({ name }) => !places.has(name) && (given[name] ?? null) !== null,
  );
  return allPlaced && hasNewAnchor ? (seen ?? defaultPlaces(before, places, notes)) : undefined;
}

/** Snapshot of the places and remarks a `Beside` is about to touch, so undo can restore them. */
export function snapshotBeside(
  beside: Beside | undefined,
  places: ReadonlyMap<string, readonly [number, number]>,
  notes: ReadonlyMap<string, ActiveNote>,
  before?: Tree,
  seen?: ReadonlyMap<string, readonly [number, number]>,
): Beside | undefined {
  if (!beside) {
    return undefined;
  }
  const existing = new Set(before?.boxes.map(({ name }) => name));
  const spots = beside.places && spotsBefore(beside.places, places, notes, before, seen);
  const oldEntries = Object.entries(beside.places ?? {}).flatMap(([path, next]) => {
    const prev = places.get(path);
    if (prev !== undefined) {
      return [[path, prev] as const];
    }
    if (spots && next !== null && existing.has(path)) {
      const was = spots.get(path);
      return isSame(was, [next[0] || 0, next[1] || 0]) ? [] : [[path, was ?? null] as const];
    }
    return [[path, null] as const];
  });
  const oldPlaces = oldEntries.length > 0 ? Object.fromEntries(oldEntries) : undefined;
  const oldNotes = beside.notes?.map(({ id }): Note => {
    const prev = notes.get(id);
    return prev ? { ...prev } : { id, says: null };
  });
  return !oldPlaces && !oldNotes
    ? undefined
    : { ...(oldPlaces && { places: oldPlaces }), ...(oldNotes && { notes: oldNotes }) };
}

/** Normalizes a note as it lives on the board, attributing it to `by` when no author is named. */
export function normalizeNote(note: Note, by?: Who): ActiveNote | undefined {
  if (note.says === null) {
    return undefined;
  }
  const author = note.by ?? by?.name;
  return {
    id: note.id,
    says: note.says,
    ...(note.on !== undefined && { on: note.on }),
    ...(note.at !== undefined && { at: [note.at[0] || 0, note.at[1] || 0] as const }),
    ...(author !== undefined && { by: author }),
    ...(note.asks && { asks: true }),
    ...(note.step && { step: note.step }),
  };
}

/**
 * What lies beside the drawing after these changes. A page that they wanted to delete, but that is still there,
 * keeps its place. Without such a change, `null` means that a page has no place of its own any more, as when
 * somebody takes back that they have put it somewhere for the first time.
 */
export function besideAfter(beside: Beside, wanted: readonly Change[], tree: Tree): Beside {
  const { places, ...others } = beside;
  if (!places) {
    return beside;
  }
  const isKept = (page: string): boolean =>
    wanted.some((one) => one.do === "remove" && one.box === page) &&
    tree.boxes.some(({ name }) => name === page);
  const own = Object.entries(places).filter(([page, at]) => at !== null || !isKept(page));
  return { ...others, ...(own.length > 0 && { places: Object.fromEntries(own) }) };
}

/** Applies `beside` to `places` and `notes`, and reports whether anything actually changed. */
export function applyBeside(
  beside: Beside | undefined,
  places: Map<string, readonly [number, number]>,
  notes: Map<string, ActiveNote>,
  by?: Who,
): boolean {
  if (!beside) {
    return false;
  }
  let changed = false;
  for (const [path, place] of Object.entries(beside.places ?? {})) {
    const prev = places.get(path) ?? null;
    const clean = place === null ? null : ([place[0] || 0, place[1] || 0] as const);
    if (!isSame(prev, clean)) {
      changed = true;
    }
    if (clean === null) {
      places.delete(path);
    } else {
      places.set(path, clean);
    }
  }
  for (const raw of beside.notes ?? []) {
    const prev = notes.get(raw.id);
    const next = normalizeNote(raw, by);
    if (!isSame(prev, next)) {
      changed = true;
    }
    if (next) {
      notes.set(raw.id, next);
    } else {
      notes.delete(raw.id);
    }
  }
  return changed;
}

/** Moves `places` and `notes` along `moved` without colliding when two pages swap names. */
export function moveBesideState(
  moved: Moved,
  places: Map<string, readonly [number, number]>,
  notes: Map<string, ActiveNote>,
): void {
  if (moved.size === 0) {
    return;
  }
  const nextPlaces = new Map<string, readonly [number, number]>();
  for (const [path, place] of places) {
    nextPlaces.set(now(path, moved), place);
  }
  places.clear();
  for (const [path, place] of nextPlaces) {
    places.set(path, place);
  }
  const there = onlyThere(moved);
  for (const [id, note] of notes) {
    const next = followNote(note, there);
    if (next !== note) {
      notes.set(id, next);
    }
  }
}

/** What stands beside a drawing. */
export interface Maps {
  readonly places: ReadonlyMap<string, readonly [number, number]>;
  readonly notes: ReadonlyMap<string, ActiveNote>;
}
/** The same after a stroke, in maps of its own, and whether the stroke itself changes something of it. */
export function besideThen(
  { places: were, notes: had }: Maps,
  moved: Moved,
  beside: Beside | undefined,
  by?: Who,
): Maps & { readonly isOther: boolean } {
  if (!beside && moved.size === 0) {
    return { places: were, notes: had, isOther: false };
  }
  const [places, notes] = [new Map(were), new Map(had)];
  moveBesideState(moved, places, notes);
  return { places, notes, isOther: applyBeside(beside, places, notes, by) };
}

function undoPlaces(
  afterTree: Tree,
  addedPages: ReadonlySet<string>,
  minePlaces: Beside["places"],
  backPlaces: Beside["places"],
  here: (path: string) => string,
  places: ReadonlyMap<string, readonly [number, number]>,
  stays: string[],
): Record<string, readonly [number, number] | null> | undefined {
  const next: Record<string, readonly [number, number] | null> = {};
  let has = false;
  for (const [oldPath, prev] of Object.entries(backPlaces ?? {})) {
    const path = here(oldPath);
    const current = places.get(path) ?? null;
    const pageThere = afterTree.boxes.some((top) => top.name === path);
    if (!isSame(current, minePlaces?.[oldPath] ?? null)) {
      if (current !== null && pageThere) {
        stays.push(`where ${path} lies`);
      }
    } else if (
      !isSame(current, prev) &&
      // A page that isn't there now can still come back, and then it lies where it did before.
      (prev !== null || !addedPages.has(path) || !pageThere)
    ) {
      next[path] = prev;
      has = true;
    }
  }
  return has ? next : undefined;
}

function restoredNote(
  afterTree: Tree,
  prev: Note,
  here: (path: string) => string,
  current: ActiveNote | undefined,
): Note | undefined {
  const restored = mapNote(prev, here);
  const canStand =
    restored.says === null || restored.on === undefined || Boolean(entryAt(afterTree, restored.on));
  return canStand && !isSame(current, normalizeNote(restored)) ? restored : undefined;
}

function undoNotes(
  afterTree: Tree,
  mineNotes: Beside["notes"],
  backNotes: Beside["notes"],
  here: (path: string) => string,
  notes: ReadonlyMap<string, ActiveNote>,
): readonly Note[] | undefined {
  const next: Note[] = [];
  for (const prev of backNotes ?? []) {
    const mineSays = mineNotes?.find((one) => one.id === prev.id)?.says ?? null;
    const current = notes.get(prev.id);
    if ((current?.says ?? null) === mineSays) {
      const restored = restoredNote(afterTree, prev, here, current);
      if (restored) {
        next.push(restored);
      }
    }
  }
  return next.length > 0 ? next : undefined;
}

function releaseAnchors(
  mine: Beside["places"],
  back: Beside["places"],
  nextPlaces: Record<string, readonly [number, number] | null> | undefined,
  nextNotes: readonly Note[] | undefined,
  here: (path: string) => string,
  places: ReadonlyMap<string, readonly [number, number]>,
  notes: ReadonlyMap<string, ActiveNote>,
): Record<string, readonly [number, number] | null> | undefined {
  if (!mine) {
    return nextPlaces;
  }
  const leftNotes = new Map(notes);
  applyBeside(nextNotes && { notes: nextNotes }, new Map(), leftNotes);
  if ([...leftNotes.values()].some((n) => n.at !== undefined)) {
    return nextPlaces;
  }
  const anchors = new Map(
    Object.entries(mine).flatMap(([k, at]) =>
      at && !(k in (back ?? {})) ? [[here(k), at] as const] : [],
    ),
  );
  const left = new Map(places);
  applyBeside(nextPlaces && { places: nextPlaces }, left, new Map());
  if (anchors.size === 0 || [...left].some(([k, at]) => !isSame(at, anchors.get(k)))) {
    return nextPlaces;
  }
  return { ...nextPlaces, ...Object.fromEntries([...left.keys()].map((k) => [k, null])) };
}

/** Works out which parts of `besideBack` still belong to `mine` and still change the board. */
export function undoBeside(
  afterTree: Tree,
  did: readonly Did[],
  mineBeside: Beside | undefined,
  besideBack: Beside | undefined,
  later: readonly StepSince[],
  places: ReadonlyMap<string, readonly [number, number]>,
  notes: ReadonlyMap<string, ActiveNote>,
  stays: string[],
): Beside | undefined {
  if (!besideBack) {
    return undefined;
  }
  // What this stroke itself has removed comes back right now, under the name that it had. But somebody can have
  // renamed or moved the box around it since then.
  const here = (path: string): string => {
    const gone = did.find(({ done }) => done.do === "remove" && isIn(path, done.box))?.done;
    const known = gone?.do === "remove" ? around(gone.box) : path;
    return known === "" ? path : nowSince(known, later) + path.slice(known.length);
  };
  const addedPages = new Set(
    did.flatMap(({ done }) =>
      done.do === "add" && (done.into === undefined || done.into === "")
        ? [here(done.box.name)]
        : [],
    ),
  );
  const rawPlaces = undoPlaces(
    afterTree,
    addedPages,
    mineBeside?.places,
    besideBack.places,
    here,
    places,
    stays,
  );
  const nextNotes = undoNotes(afterTree, mineBeside?.notes, besideBack.notes, here, notes);
  const nextPlaces = releaseAnchors(
    mineBeside?.places,
    besideBack.places,
    rawPlaces,
    nextNotes,
    here,
    places,
    notes,
  );
  if (!nextPlaces && !nextNotes) {
    return undefined;
  }
  return { ...(nextPlaces && { places: nextPlaces }), ...(nextNotes && { notes: nextNotes }) };
}

export interface UndoPlan {
  readonly changes: readonly Change[];
  readonly stays: readonly string[];
  readonly undoes: string;
  readonly beside?: Beside;
}

/** What came of taking something back. */
export interface Undone {
  readonly did: boolean;
  /** What somebody else has worked on since then. */
  readonly stays: readonly string[];
  /** Boxes that have other addresses after it. */
  readonly moved?: Moved;
  /** Why it can't be taken back right now. */
  readonly why?: string | undefined;
}

/** Shared undo calculation over one ordered stroke timeline (`Room` and `Copy` both use it). */
export function planUndo(
  tree: Tree,
  places: ReadonlyMap<string, readonly [number, number]>,
  notes: ReadonlyMap<string, ActiveNote>,
  timeline: readonly HistoryEntry[],
  at: number,
): UndoPlan {
  const target = timeline[at] as HistoryEntry;
  const later = timeline.slice(at + 1);
  const taken = takeBack(tree, target, later);
  const stays = [...taken.stays];
  const afterTree = change(tree, taken.changes).tree;
  const effectiveChanges = afterTree === tree ? [] : taken.changes;
  const beside = undoBeside(
    afterTree,
    target.did,
    target.beside,
    target.besideBack,
    later,
    places,
    notes,
    stays,
  );
  return {
    changes: effectiveChanges,
    stays,
    undoes: target.id,
    ...(beside && { beside }),
  };
}

function ownActiveIndices(
  timeline: readonly HistoryEntry[],
  page: string,
  passed: ReadonlySet<string>,
): readonly number[] {
  const gone = new Set<string>(passed);
  for (const one of timeline) {
    // A page only takes back what is its own.
    if (one.undoes !== undefined && one.page === page) {
      gone.add(one.undoes);
    }
  }
  const ownIndices: number[] = [];
  for (const [index, one] of timeline.entries()) {
    if (one.page === page && !gone.has(one.id)) {
      ownIndices.push(index);
    }
  }
  return ownIndices;
}

/** Finds the timeline index of `page`'s next undo or redo stroke, or `-1` when none applies. */
export function pickUndoIndex(
  timeline: readonly HistoryEntry[],
  page: string,
  passed: ReadonlySet<string>,
  retired: ReadonlySet<string>,
  isRedo: boolean,
): number {
  const ownIndices = ownActiveIndices(timeline, page, passed);
  if (!isRedo) {
    for (let k = ownIndices.length - 1; k >= 0; k--) {
      const at = ownIndices[k] as number;
      if (timeline[at]?.kind !== "undo") {
        return at;
      }
    }
    return -1;
  }
  const lastAt = ownIndices.at(-1);
  const lastKind = lastAt === undefined ? undefined : timeline[lastAt]?.kind;
  if (lastKind !== "undo" && lastKind !== "redo") {
    return -1;
  }
  for (let k = ownIndices.length - 1; k >= 0; k--) {
    const at = ownIndices[k] as number;
    const entry = timeline[at];
    if (entry?.kind === "undo" && !retired.has(entry.id)) {
      return at;
    }
  }
  return -1;
}
