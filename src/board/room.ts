// The server's side of one board: puts strokes in order, remembers the last 400 so a retried
// stroke is never done twice and an agent can read against what it saw, and guards held boxes.
import {
  doneOf,
  follow,
  followBeside,
  type Moved,
  now,
  type StepSince,
  takeBack,
} from "#board/stroke";
import type { Beside, Hand, Note, Sent, Start, Stroke, Who } from "#board/wire";
import type { Change, Did } from "#bones/act";
import { entryAt, isIn, nameIn } from "#bones/address";
import { change } from "#bones/change";
import { readText, writeText } from "#bones/text";
import { isSame, type Tree } from "#bones/tree";

export interface Kept {
  readonly stroke: Stroke;
  readonly did: readonly Did[];
  readonly moved: Moved;
  /** The drawing before this stroke. */
  readonly before: Tree;
  readonly besideBack?: Beside;
}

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

interface Held {
  readonly by: Who;
  readonly page: string;
  box: string;
  readonly does: "types" | "carries";
  readonly until?: number;
}

export const KEEP = 400;
const HOLD_MS = 4000;
const TAKEN = /is already there/;

/** Snapshot of the places and remarks a `Beside` is about to touch, so undo can restore them. */
export function snapshotBeside(
  beside: Beside | undefined,
  places: ReadonlyMap<string, readonly [number, number]>,
  notes: ReadonlyMap<string, ActiveNote>,
): Beside | undefined {
  if (!beside) {
    return undefined;
  }
  const oldPlaces =
    beside.places &&
    Object.fromEntries(Object.keys(beside.places).map((path) => [path, places.get(path) ?? null]));
  const oldNotes = beside.notes?.map(({ id }): Note => {
    const prev = notes.get(id);
    return prev ? { ...prev } : { id, says: null };
  });
  return { ...(oldPlaces && { places: oldPlaces }), ...(oldNotes && { notes: oldNotes }) };
}

/** Normalizes a note as it lives on the board, attributing it to `by` when no author is named. */
export function normalizeNote(note: Note, by?: Who): ActiveNote | undefined {
  if (note.says === null) {
    return undefined;
  }
  const author = note.by ?? by?.name;
  const asks = note.asks ?? (note.by === undefined ? by?.isAgent : undefined);
  return {
    id: note.id,
    says: note.says,
    ...(note.on !== undefined && { on: note.on }),
    ...(note.at !== undefined && { at: note.at }),
    ...(author !== undefined && { by: author }),
    ...(asks && { asks: true }),
  };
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
    if (!isSame(prev, place)) {
      changed = true;
    }
    if (place === null) {
      places.delete(path);
    } else {
      places.set(path, place);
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
  for (const [id, note] of notes) {
    if (note.on !== undefined) {
      const to = now(note.on, moved);
      if (to !== note.on) {
        notes.set(id, { ...note, on: to });
      }
    }
  }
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
      (prev === null ? !addedPages.has(path) || !pageThere : pageThere)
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
  const restored: Note = prev.on === undefined ? prev : { ...prev, on: here(prev.on) };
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

/** Works out which parts of `besideBack` still belong to `mine` and still change the board. */
export function undoBeside(
  afterTree: Tree,
  did: readonly Did[],
  mineBeside: Beside | undefined,
  besideBack: Beside | undefined,
  later: readonly Moved[],
  places: ReadonlyMap<string, readonly [number, number]>,
  notes: ReadonlyMap<string, ActiveNote>,
  stays: string[],
): Beside | undefined {
  if (!besideBack) {
    return undefined;
  }
  const here = (path: string): string => later.reduce((at, moved) => now(at, moved), path);
  const addedPages = new Set(
    did.flatMap(({ done }) =>
      done.do === "add" && (done.into === undefined || done.into === "")
        ? [here(done.box.name)]
        : [],
    ),
  );
  const nextPlaces = undoPlaces(
    afterTree,
    addedPages,
    mineBeside?.places,
    besideBack.places,
    here,
    places,
    stays,
  );
  const nextNotes = undoNotes(afterTree, mineBeside?.notes, besideBack.notes, here, notes);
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
    later.map(({ moved }) => moved),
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

/** The server's side of one board: the drawing, the order, who has what in hand. */
export class Room {
  tree: Tree;
  n: number;
  readonly places = new Map<string, readonly [number, number]>();
  readonly notes = new Map<string, ActiveNote>();
  private readonly kept: Kept[] = [];
  private readonly busy = new Map<string, Held>();
  private readonly passed = new Set<string>();

  constructor(start: Start = { n: 0, text: "", beside: {} }) {
    this.tree = readText(start.text).tree;
    this.n = start.n;
    applyBeside(start.beside, this.places, this.notes);
  }

  take(
    sent: Sent,
    by: Who,
    time?: number,
  ): { stroke?: Stroke; isTaken?: true; wrong: readonly string[] } {
    const already = this.kept.find(({ stroke }) => stroke.id === sent.id);
    if (already) {
      return { stroke: already.stroke, wrong: [] };
    }
    if (this.treeAt(sent.at) === undefined) {
      return {
        wrong: [`Too much has changed since stroke ${sent.at}; read the board again first.`],
      };
    }
    const missed = this.since(sent.at, sent.page).map(({ moved }) => moved);
    const held: string[] = [];
    const wanted = sent.changes
      .map((one) => missed.reduce(follow, one))
      .filter((one) => {
        const why =
          one.do === "remove" || one.do === "move"
            ? this.heldWhy(one.box, sent.page, time)
            : undefined;
        if (why !== undefined) {
          held.push(why);
        }
        return why === undefined;
      });
    const before = this.tree;
    const answer = change(before, wanted);
    const wrong = [...held, ...answer.wrong.map(({ what }) => what)];
    if (answer.wrong.some(({ what }) => TAKEN.test(what))) {
      return { isTaken: true, wrong };
    }
    const beside = sent.beside && missed.reduce(followBeside, sent.beside);
    const besideBack = snapshotBeside(beside, this.places, this.notes);
    if (answer.tree === before && !this.hasBesideChange(beside, by) && sent.undoes === undefined) {
      return { wrong };
    }
    this.tree = answer.tree;
    moveBesideState(answer.moved, this.places, this.notes);
    for (const one of this.busy.values()) {
      one.box = now(one.box, answer.moved);
    }
    applyBeside(beside, this.places, this.notes, by);
    const stroke: Stroke = {
      n: ++this.n,
      id: sent.id,
      page: sent.page,
      by,
      changes: doneOf(answer),
      ...(beside && { beside }),
      ...(sent.undoes !== undefined && { undoes: sent.undoes }),
    };
    this.kept.push({
      stroke,
      did: answer.did,
      moved: answer.moved,
      before,
      ...(besideBack && { besideBack }),
    });
    if (this.kept.length > KEEP) {
      this.kept.splice(0, this.kept.length - KEEP);
    }
    return { stroke, wrong };
  }

  hold(hand: Hand, by: Who, page = by.id, time?: number): void {
    if (hand.box === undefined || (hand.does !== "types" && hand.does !== "carries")) {
      this.busy.delete(page);
      return;
    }
    this.busy.set(page, {
      by,
      page,
      box: hand.box,
      does: hand.does,
      ...(time !== undefined && { until: time + HOLD_MS }),
    });
  }

  /** Releases anything this page held when it leaves the board. */
  leave(page: string): void {
    this.busy.delete(page);
  }

  /** The last 400 strokes after `n`, each with its sentences. */
  since(n: number, page?: string): readonly Kept[] {
    return this.kept.filter(
      ({ stroke }) => stroke.n > n && (page === undefined || stroke.page !== page),
    );
  }

  /** The drawing at stroke `n`, or `undefined` when more than 400 strokes have passed since. */
  treeAt(n: number): Tree | undefined {
    return n === this.n ? this.tree : this.kept.find(({ stroke }) => stroke.n === n + 1)?.before;
  }

  beside(): Beside {
    return {
      places: Object.fromEntries([...this.places].map(([path, [x, y]]) => [path, [x, y] as const])),
      notes: [...this.notes.values()].map((note) => ({
        ...note,
        ...(note.at && { at: [note.at[0], note.at[1]] as const }),
      })),
    };
  }

  start(): Start {
    return {
      n: this.n,
      text: writeText(this.tree),
      beside: this.beside(),
      moved: this.kept.map(({ stroke, moved }) => ({
        n: stroke.n,
        page: stroke.page,
        moved: Object.fromEntries(moved),
      })),
    };
  }

  /** What takes back this page's last stroke that still stands, passing over no-ops. */
  undo(page: string): UndoPlan | undefined {
    const timeline: HistoryEntry[] = this.kept.map((one) => ({
      id: one.stroke.id,
      page: one.stroke.page,
      did: one.did,
      moved: one.moved,
      ...(one.stroke.beside && { beside: one.stroke.beside }),
      ...(one.besideBack && { besideBack: one.besideBack }),
      ...(one.stroke.undoes !== undefined && { undoes: one.stroke.undoes }),
    }));
    const depth = new Map<string, number>();
    const gone = new Set<string>(this.passed);
    for (const one of timeline) {
      if (one.undoes !== undefined) {
        gone.add(one.undoes);
      }
      const prev = one.undoes === undefined ? -1 : (depth.get(one.undoes) ?? 0);
      depth.set(one.id, prev + 1);
    }
    for (let at = timeline.length - 1; at >= 0; at--) {
      const entry = timeline[at];
      if (
        !entry ||
        entry.page !== page ||
        gone.has(entry.id) ||
        (depth.get(entry.id) ?? 0) % 2 !== 0
      ) {
        continue;
      }
      const plan = planUndo(this.tree, this.places, this.notes, timeline, at);
      if (plan.changes.length === 0 && !plan.beside) {
        this.passed.add(entry.id);
        if (plan.stays.length === 0) {
          continue;
        }
      }
      return plan;
    }
    return undefined;
  }

  private heldWhy(path: string, senderPage: string, time?: number): string | undefined {
    for (const [heldPage, one] of this.busy) {
      if (one.until !== undefined && time !== undefined && one.until <= time) {
        this.busy.delete(heldPage);
        continue;
      }
      if (heldPage !== senderPage && (isIn(one.box, path) || isIn(path, one.box))) {
        const action = one.does === "types" ? "is typing in" : "is carrying";
        return `${one.by.name} ${action} ${nameIn(one.box)} right now`;
      }
    }
    return undefined;
  }

  private hasBesideChange(beside: Beside | undefined, by: Who): boolean {
    if (!beside) {
      return false;
    }
    const places = new Map(this.places);
    const notes = new Map(this.notes);
    return applyBeside(beside, places, notes, by);
  }
}
