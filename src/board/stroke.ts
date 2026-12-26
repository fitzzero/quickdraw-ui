// How one stroke follows boxes that somebody else has renamed or moved meanwhile, how only my
// own changes are taken back, and how a hand's box gets the next free name when two meet.
import type { Beside } from "#board/wire";
import type { Change, Did } from "#bones/act";
import { around, entryAt, isIn, join, nameIn } from "#bones/address";
import { change } from "#bones/change";
import { listIn, type Where } from "#bones/edit";
import { type Box, type Facts, isSame, type Tree } from "#bones/tree";

export type Moved = ReadonlyMap<string, string>;

export const doneOf = ({ did }: { readonly did: readonly Did[] }): Change[] =>
  did.map(({ done }) => done);
export const backOf = ({ did }: { readonly did: readonly Did[] }): Change[] =>
  [...did].reverse().flatMap(({ back }) => back);

/** Where an address points after others have renamed or moved boxes. The longest part counts. */
export function now(address: string, moved: Moved): string {
  if (moved.size === 0) {
    return address;
  }
  let path = address;
  while (path !== "") {
    const to = moved.get(path);
    if (to !== undefined) {
      return to + address.slice(path.length);
    }
    const dot = path.lastIndexOf(".");
    path = dot === -1 ? "" : path.slice(0, dot);
  }
  return address;
}

type MapAddress = (address: string) => string;

const mapBox = (box: Box, map: MapAddress): Box => ({
  ...box,
  ...(box.over !== undefined && { over: map(box.over) }),
  ...(box.same !== undefined && { same: map(box.same) }),
  ...(box.near && { near: box.near.map((near) => ({ ...near, to: map(near.to) })) }),
  ...(box.inside && { inside: box.inside.map((one) => mapBox(one, map)) }),
});

function mapWhere(place: Where | undefined, map: MapAddress): { readonly place?: Where } {
  if (place === undefined) {
    return {};
  }
  if (typeof place === "string") {
    return { place };
  }
  const next = "after" in place ? { after: map(place.after) } : { before: map(place.before) };
  return { place: next };
}

function mapChange(one: Change, map: MapAddress): Change {
  switch (one.do) {
    case "connect":
    case "disconnect":
      return {
        ...one,
        arrow: { ...one.arrow, from: map(one.arrow.from), to: map(one.arrow.to) },
      };
    case "add":
      return {
        ...one,
        box: mapBox(one.box, map),
        ...(one.into !== undefined && { into: one.into === "" ? "" : map(one.into) }),
        ...mapWhere(one.place, map),
      };
    case "set": {
      const { inside: _inside, name: _name, ...facts } = mapBox({ ...one.facts, name: "" }, map);
      return { ...one, box: map(one.box), facts };
    }
    case "move":
      return {
        ...one,
        box: map(one.box),
        ...(one.into !== undefined && { into: one.into === "" ? "" : map(one.into) }),
        ...mapWhere(one.place, map),
      };
    default:
      return { ...one, box: map(one.box) };
  }
}

/** The same change after others have renamed or moved boxes. Every address in it is whole. */
export function follow(one: Change, moved: Moved): Change {
  return moved.size === 0 ? one : mapChange(one, (address) => now(address, moved));
}

/** Places and remarks after boxes or pages have moved or got another name. */
export function followBeside(beside: Beside, moved: Moved): Beside {
  if (moved.size === 0) {
    return beside;
  }
  const places =
    beside.places &&
    Object.fromEntries(
      Object.entries(beside.places).map(([path, place]) => [now(path, moved), place]),
    );
  const notes = beside.notes?.map((note) =>
    note.on === undefined ? note : { ...note, on: now(note.on, moved) },
  );
  return { ...(places && { places }), ...(notes && { notes }) };
}

export interface TakenBack {
  readonly changes: readonly Change[];
  /** What stays, because somebody else has worked on it since. */
  readonly stays: readonly string[];
}

interface RestoredBox {
  readonly path: string;
  readonly undoAt: number;
}

interface UndoState {
  here: Tree;
  readonly changes: Change[];
  readonly stays: string[];
  readonly undoMoved: Moved[];
  readonly restored: Map<number, RestoredBox>;
}

function ownMoveOf(done: Change): Moved {
  if (done.do === "rename") {
    const to = join(around(done.box), done.name);
    return to === done.box ? new Map() : new Map([[done.box, to]]);
  }
  if (done.do === "move") {
    const to = join(done.into ?? around(done.box), nameIn(done.box));
    return to === done.box ? new Map() : new Map([[done.box, to]]);
  }
  return new Map();
}

function tryChange(state: UndoState, candidate: Change): boolean {
  const answer = change(state.here, [candidate]);
  if (answer.wrong.length > 0) {
    return false;
  }
  state.here = answer.tree;
  state.changes.push(candidate);
  if (answer.moved.size > 0) {
    state.undoMoved.push(answer.moved);
  }
  return true;
}

function traceAddress(
  address: string,
  fromStep: number,
  did: readonly Did[],
  ownMoved: readonly Moved[],
  since: readonly Moved[],
  state: UndoState,
): string {
  let current = address;
  for (let j = fromStep; j < did.length; j++) {
    const step = did[j]?.done;
    if (step?.do === "remove" && isIn(current, step.box)) {
      const broughtBack = state.restored.get(j);
      if (!broughtBack) {
        return "\0";
      }
      const reborn = broughtBack.path + current.slice(step.box.length);
      return state.undoMoved.slice(broughtBack.undoAt).reduce(now, reborn);
    }
    const moved = ownMoved[j];
    if (moved) {
      current = now(current, moved);
    }
  }
  const afterSince = since.reduce(now, current);
  return state.undoMoved.reduce(now, afterSince);
}

/**
 * What of a stroke can still be taken back. `since` says where its boxes are now. Whatever
 * somebody else has changed since stays as it is, and `stays` says why.
 */
export function takeBack(
  tree: Tree,
  step: { readonly did: readonly Did[] },
  since: readonly Moved[],
): TakenBack {
  const state: UndoState = {
    here: tree,
    changes: [],
    stays: [],
    undoMoved: [],
    restored: new Map(),
  };
  const ownMoved = step.did.map(({ done }) => ownMoveOf(done));
  for (let at = step.did.length - 1; at >= 0; at--) {
    const item = step.did[at];
    if (!item) {
      continue;
    }
    const mapAfter: MapAddress = (addr) =>
      traceAddress(addr, at + 1, step.did, ownMoved, since, state);
    const [rawFirst, ...rawMore] = item.back;
    if (rawFirst) {
      const first = mapChange(rawFirst, mapAfter);
      const mapFromHere: MapAddress = (addr) =>
        traceAddress(addr, at, step.did, ownMoved, since, state);
      undoOne(state, at, mapChange(item.done, mapAfter), first, rawMore, mapFromHere);
    }
  }
  return { changes: state.changes, stays: state.stays };
}

function undoOne(
  state: UndoState,
  stepAt: number,
  mine: Change,
  first: Change,
  rawMore: readonly Change[],
  mapFromHere: MapAddress,
): void {
  switch (first.do) {
    case "set":
      undoSet(state, mine, first);
      return;
    case "rename":
      undoRename(state, mine, first);
      return;
    case "move":
      undoMove(
        state,
        mine,
        first,
        rawMore.map((one) => mapChange(one, mapFromHere)),
      );
      return;
    case "remove":
      undoRemove(state, mine, first);
      return;
    case "add":
      undoAdd(state, stepAt, first, rawMore, mapFromHere);
      return;
    default:
      undoArrow(state, mine, first);
  }
}

function undoSet(
  state: UndoState,
  mine: Change,
  first: Extract<Change, { readonly do: "set" }>,
): void {
  const spot = entryAt(state.here, first.box);
  if (!spot || mine.do !== "set") {
    state.stays.push(`${first.box} is gone`);
    return;
  }
  const keys = [...new Set([...Object.keys(mine.facts), ...(mine.not ?? [])])] as (keyof Facts)[];
  const still = keys.filter((key) => isSame(spot.box[key], mine.facts[key]));
  if (still.length < keys.length) {
    const kept = keys.filter((key) => !still.includes(key));
    state.stays.push(`${kept.join(", ")} of ${first.box}`);
  }
  if (still.length === 0) {
    return;
  }
  const facts = Object.fromEntries(
    Object.entries(first.facts).filter(([key]) => still.includes(key as keyof Facts)),
  ) as Facts;
  const not = (first.not ?? []).filter((key) => still.includes(key));
  const candidate: Change = { do: "set", box: first.box, facts, ...(not.length > 0 && { not }) };
  const answer = change(state.here, [candidate]);
  const after = entryAt(answer.tree, first.box)?.box;
  const others = [
    ...new Set([...Object.keys(spot.box), ...(after ? Object.keys(after) : [])]),
  ] as (keyof Box)[];
  const clobbers =
    !after ||
    others.some((key) => !still.includes(key as keyof Facts) && !isSame(after[key], spot.box[key]));
  if (answer.wrong.length > 0 || clobbers) {
    if (still.length === keys.length) {
      state.stays.push(first.box);
    }
    return;
  }
  state.here = answer.tree;
  state.changes.push(candidate);
}

function undoRename(
  state: UndoState,
  mine: Change,
  first: Extract<Change, { readonly do: "rename" }>,
): void {
  const isMine = mine.do === "rename" && nameIn(first.box) === mine.name;
  if (!isMine || !tryChange(state, first)) {
    state.stays.push(`the name of ${first.box}`);
  }
}

function undoMove(
  state: UndoState,
  mine: Change,
  first: Extract<Change, { readonly do: "move" }>,
  more: readonly Change[],
): void {
  const isMine = mine.do === "move" && around(first.box) === (mine.into ?? "");
  if (!isMine) {
    state.stays.push(`where ${first.box} is`);
    return;
  }
  const { place: _place, ...anywhere } = first;
  if (!tryChange(state, first) && !tryChange(state, { ...anywhere, place: "last" })) {
    state.stays.push(`where ${first.box} is`);
    return;
  }
  const backAt = join(first.into ?? around(first.box), nameIn(first.box));
  for (const extra of more) {
    if (extra.do === "set") {
      tryChange(state, { ...extra, box: backAt });
    }
  }
}

function undoRemove(
  state: UndoState,
  mine: Change,
  first: Extract<Change, { readonly do: "remove" }>,
): void {
  const spot = entryAt(state.here, first.box);
  if (!spot || mine.do !== "add") {
    return;
  }
  const hasArrows = state.here.arrows.some(
    ({ from, to }) => isIn(from, first.box) || isIn(to, first.box),
  );
  if (!isSame(spot.box, mine.box) || hasArrows || !tryChange(state, first)) {
    state.stays.push(first.box);
  }
}

function undoAdd(
  state: UndoState,
  stepAt: number,
  first: Extract<Change, { readonly do: "add" }>,
  rawMore: readonly Change[],
  mapFromHere: MapAddress,
): void {
  const { place: _place, ...anywhere } = first;
  if (!tryChange(state, first) && !tryChange(state, { ...anywhere, place: "last" })) {
    state.stays.push(`${first.box.name} can't come back`);
    return;
  }
  state.restored.set(stepAt, {
    path: join(first.into ?? "", first.box.name),
    undoAt: state.undoMoved.length,
  });
  for (const raw of rawMore) {
    const extra = mapChange(raw, mapFromHere);
    if (extra.do === "connect") {
      const taken = state.here.arrows.some(
        (arrow) => arrow.from === extra.arrow.from && arrow.to === extra.arrow.to,
      );
      if (!taken) {
        tryChange(state, extra);
      }
    }
  }
}

function undoArrow(
  state: UndoState,
  mine: Change,
  first: Extract<Change, { readonly do: "connect" | "disconnect" }>,
): void {
  const label = `the arrow ${first.arrow.from} -> ${first.arrow.to}`;
  const current = state.here.arrows.find(
    (arrow) => arrow.from === first.arrow.from && arrow.to === first.arrow.to,
  );
  if (mine.do === "connect") {
    if (!current) {
      if (first.do === "connect") {
        state.stays.push(label);
      }
      return;
    }
    if (current.does !== mine.arrow.does || !tryChange(state, first)) {
      state.stays.push(label);
    }
    return;
  }
  if (current) {
    if (current.does !== first.arrow.does) {
      state.stays.push(label);
    }
    return;
  }
  if (!tryChange(state, first)) {
    state.stays.push(label);
  }
}

const isTaken = (list: readonly Box[], name: string, own?: Box): boolean =>
  list.some((one) => one !== own && one.name.toLowerCase() === name.toLowerCase());

/** The next name with a number that nobody has in any of these lists: "Box 2" after "Box". */
export function freeName(name: string, ...lists: readonly (readonly Box[])[]): string {
  const [, word = name, number = "1"] = /^(.*?)(?: (\d+))?$/.exec(name) ?? [];
  let next = name;
  for (let k = Number(number) + 1; lists.some((list) => isTaken(list, next)); k++) {
    next = `${word} ${k}`;
  }
  return next;
}

interface FitState {
  here: Tree;
  readonly changes: Change[];
  readonly gave: Map<string, string>;
}

function runFit(state: FitState, candidate: Change): boolean {
  const answer = change(state.here, [candidate]);
  if (answer.wrong.length > 0) {
    return false;
  }
  state.here = answer.tree;
  state.changes.push(candidate);
  return true;
}

/**
 * The same changes on a tree where somebody else has taken a name meanwhile: the box gets the
 * next number, and what comes later in the list follows. A hand is never told about names.
 */
export function fit(
  tree: Tree,
  list: readonly Change[],
  gave: Map<string, string> = new Map(),
): { readonly tree: Tree; readonly changes: Change[] } {
  const state: FitState = { here: tree, changes: [], gave };
  for (const raw of list) {
    fitOne(state, raw);
  }
  return { tree: state.here, changes: state.changes };
}

function fitAdd(state: FitState, one: Extract<Change, { readonly do: "add" }>): void {
  const into = one.into ?? "";
  if (into !== "" && !entryAt(state.here, into)) {
    return;
  }
  const siblings = listIn(state.here, into);
  const name = freeName(one.box.name, siblings);
  let place = one.place;
  if (name !== one.box.name) {
    state.gave.set(join(into, one.box.name), join(into, name));
    if (place === "first") {
      const [, base = one.box.name] = /^(.*?)(?: \d+)?$/.exec(one.box.name) ?? [];
      const prefix = base.toLowerCase();
      const twin = [...siblings]
        .reverse()
        .find(
          (box) =>
            box.name.toLowerCase() === prefix || box.name.toLowerCase().startsWith(`${prefix} `),
        );
      if (twin) {
        place = { after: join(into, twin.name) };
      }
    }
  }
  runFit(state, { ...one, box: { ...one.box, name }, ...(place !== undefined && { place }) });
}

function fitOne(state: FitState, raw: Change): void {
  const one = follow(raw, state.gave);
  if (one.do === "add") {
    fitAdd(state, one);
    return;
  }
  if (one.do !== "rename" && one.do !== "move") {
    runFit(state, one);
    return;
  }
  const spot = entryAt(state.here, one.box);
  if (!spot) {
    return;
  }
  const home = around(spot.path);
  const others = listIn(state.here, home).filter((box) => box !== spot.box);
  if (one.do === "rename") {
    const name = freeName(one.name, others);
    if (name !== one.name) {
      state.gave.set(join(home, one.name), join(home, name));
    }
    runFit(state, { ...one, name });
    return;
  }
  fitMove(state, raw, one, spot.box, home, others);
}

function fitMove(
  state: FitState,
  raw: Change,
  one: Extract<Change, { readonly do: "move" }>,
  box: Box,
  home: string,
  others: readonly Box[],
): void {
  const into = one.into ?? home;
  if (into !== "" && !entryAt(state.here, into)) {
    return;
  }
  const rawLeaf = raw.do === "move" ? nameIn(raw.box) : box.name;
  const target = listIn(state.here, into);
  if (into === home || !isTaken(target, box.name)) {
    if (runFit(state, one) && box.name !== rawLeaf) {
      state.gave.set(join(into, rawLeaf), join(into, box.name));
    }
    return;
  }
  const name = freeName(box.name, others, target);
  if (runFit(state, { do: "rename", box: one.box, name })) {
    state.gave.set(join(into, box.name), join(into, name));
    if (rawLeaf !== box.name) {
      state.gave.set(join(into, rawLeaf), join(into, name));
    }
    runFit(state, { ...one, box: join(home, name) });
  }
}
