// Fast paths for `Copy.hear`: skips replaying waiting strokes when an own confirmed stroke matched
// `shown`, or when a foreign stroke commutes cleanly with every waiting stroke in `mine`.
import type { Moved } from "#board/stroke";
import type { TrackedChange } from "#board/transport";
import type { Beside, Stroke } from "#board/wire";
import type { Change, Did } from "#bones/act";
import { around, entryAt, isIn, join, nameIn } from "#bones/address";
import { change } from "#bones/change";
import { listIn, pointingInto, type Where } from "#bones/edit";
import { type Box, type Facts, isSame, type Tree } from "#bones/tree";

/** True when the server executed the exact changes and places that `mine[0]` already showed. */
export function sameAsShownHead(
  head:
    | {
        readonly id: string;
        readonly live?: { readonly did: readonly Did[]; readonly beside?: Beside } | undefined;
      }
    | undefined,
  stroke: Stroke,
): boolean {
  if (head?.id !== stroke.id || !head.live) {
    return false;
  }
  const shownChanges = head.live.did.map(({ done }) => done);
  const shownBeside = head.live.beside;
  if ((stroke.beside?.notes?.length ?? 0) > 0 || (shownBeside?.notes?.length ?? 0) > 0) {
    return false;
  }
  return isSame(stroke.changes, shownChanges) && isSame(stroke.beside?.places, shownBeside?.places);
}

const topPageOf = (address: string): string => address.split(".", 1)[0] ?? "";
const nameKey = (container: string, leaf: string): string => `${container}\0${leaf.toLowerCase()}`;

const factsHavePointers = (facts: Facts): boolean =>
  (facts.over ?? facts.same ?? facts.for) !== undefined || (facts.near?.length ?? 0) > 0;

function boxHasPointers(box: Box): boolean {
  return factsHavePointers(box) || box.inside?.some(boxHasPointers) === true;
}

function changeHasPointers(one: Change): boolean {
  switch (one.do) {
    case "add":
      return boxHasPointers(one.box);
    case "set":
      return factsHavePointers(one.facts);
    case "connect":
    case "disconnect":
      return true;
    default:
      return false;
  }
}

interface PendingSlice {
  readonly id: string;
  readonly tracked: readonly TrackedChange[];
  readonly beside?: Beside;
  readonly undoes?: string;
}

interface MineFootprint {
  readonly subtrees: string[];
  readonly names: Set<string>;
  readonly edgeContainers: Set<string>;
  readonly restContainers: Set<string>;
  readonly anchors: Set<string>;
}

function recordMinePlace(fp: MineFootprint, into: string, place: Where | undefined): void {
  if (!place || typeof place === "string") {
    fp.edgeContainers.add(into);
    return;
  }
  const anchor = "after" in place ? place.after : place.before;
  fp.anchors.add(anchor);
  fp.subtrees.push(anchor);
}

function recordMineChange(fp: MineFootprint, one: Change): boolean {
  if (changeHasPointers(one)) {
    return false;
  }
  switch (one.do) {
    case "add": {
      const into = one.into ?? "";
      fp.subtrees.push(join(into, one.box.name));
      fp.names.add(nameKey(into, one.box.name));
      if (one.box.rest) {
        fp.restContainers.add(into);
      }
      recordMinePlace(fp, into, one.place);
      return true;
    }
    case "set":
      fp.subtrees.push(one.box);
      fp.restContainers.add(around(one.box));
      return true;
    case "rename": {
      const home = around(one.box);
      fp.subtrees.push(one.box, join(home, one.name));
      fp.names.add(nameKey(home, nameIn(one.box)));
      fp.names.add(nameKey(home, one.name));
      return true;
    }
    case "move": {
      const home = around(one.box);
      const into = one.into ?? home;
      const leaf = nameIn(one.box);
      fp.subtrees.push(one.box, join(into, leaf));
      fp.names.add(nameKey(home, leaf));
      fp.names.add(nameKey(into, leaf));
      fp.restContainers.add(home);
      fp.restContainers.add(into);
      recordMinePlace(fp, into, one.place);
      return true;
    }
    case "remove": {
      const home = around(one.box);
      fp.subtrees.push(one.box);
      fp.names.add(nameKey(home, nameIn(one.box)));
      fp.edgeContainers.add(home);
      fp.restContainers.add(home);
      return true;
    }
    case "connect":
    case "disconnect":
      return false;
  }
}

function buildMineFootprint(
  mine: readonly PendingSlice[],
  alreadyInSure: ReadonlySet<string>,
): MineFootprint | undefined {
  const fp: MineFootprint = {
    subtrees: [],
    names: new Set(),
    edgeContainers: new Set(),
    restContainers: new Set(),
    anchors: new Set(),
  };
  for (const item of mine) {
    if (
      item.beside !== undefined ||
      item.undoes !== undefined ||
      alreadyInSure.has(item.id) ||
      item.tracked.length === 0
    ) {
      return undefined;
    }
    for (const tracked of item.tracked) {
      if (!recordMineChange(fp, tracked.change)) {
        return undefined;
      }
    }
  }
  return fp;
}

function tryPatchUntouchedPages(
  oldSure: Tree,
  newSure: Tree,
  moved: Moved,
  fp: MineFootprint,
  currentShown: Tree,
): Tree | undefined {
  if (moved.size > 0 || oldSure.boxes.length !== newSure.boxes.length || fp.names.has("\0")) {
    return undefined;
  }
  const minePages = new Set(fp.subtrees.map(topPageOf));
  if (minePages.has("") || fp.edgeContainers.has("")) {
    return undefined;
  }
  const changed = new Map<string, Box>();
  for (const [index, oldBox] of oldSure.boxes.entries()) {
    const newBox = newSure.boxes[index];
    if (!newBox || oldBox.name !== newBox.name) {
      return undefined;
    }
    if (oldBox !== newBox) {
      if (minePages.has(newBox.name)) {
        return undefined;
      }
      changed.set(newBox.name, newBox);
    }
  }
  if (changed.size === 0) {
    return currentShown;
  }
  const oldByName = new Map(oldSure.boxes.map((b) => [b.name, b]));
  const nextBoxes: Box[] = [];
  for (const top of currentShown.boxes) {
    const replacement = changed.get(top.name);
    if (!replacement) {
      nextBoxes.push(top);
    } else if (top === oldByName.get(top.name)) {
      nextBoxes.push(replacement);
    } else {
      return undefined;
    }
  }
  return { ...currentShown, boxes: nextBoxes };
}

const isDisjoint = (fp: MineFootprint, path: string): boolean =>
  fp.subtrees.every((mp) => !isIn(path, mp) && !isIn(mp, path));

function firstChildClean(
  oldSure: Tree,
  fp: MineFootprint,
  container: string,
  boxPath?: string,
): boolean {
  const first = listIn(oldSure, container)[0];
  if (!first) {
    return true;
  }
  const firstPath = join(container, first.name);
  if (boxPath !== undefined && firstPath === boxPath) {
    return !fp.edgeContainers.has(container);
  }
  return isDisjoint(fp, firstPath);
}

function checkForeignPlacement(
  oldSure: Tree,
  fp: MineFootprint,
  into: string,
  leaf: string,
  place: Where | undefined,
): boolean {
  const dest = join(into, leaf);
  if (!isDisjoint(fp, dest) || fp.names.has(nameKey(into, leaf)) || fp.restContainers.has(into)) {
    return false;
  }
  if (place === "first") {
    return !fp.edgeContainers.has(into) && firstChildClean(oldSure, fp, into);
  }
  if (place && typeof place === "object" && "after" in place) {
    return isDisjoint(fp, place.after) && !fp.anchors.has(place.after);
  }
  return false;
}

function existingForeignSourceClean(
  oldSure: Tree,
  fp: MineFootprint,
  path: string,
  isSet: boolean,
): boolean {
  const oldEntry = entryAt(oldSure, path);
  if (!oldEntry || boxHasPointers(oldEntry.box) || !isDisjoint(fp, path)) {
    return false;
  }
  if (!isSet && pointingInto(oldSure, path).length > 0) {
    return false;
  }
  return isSet || firstChildClean(oldSure, fp, around(path), path);
}

function renameCommutes(
  oldSure: Tree,
  fp: MineFootprint,
  sc: Extract<Change, { readonly do: "rename" }>,
): boolean {
  const home = around(sc.box);
  return (
    existingForeignSourceClean(oldSure, fp, sc.box, false) &&
    isDisjoint(fp, join(home, sc.name)) &&
    !fp.names.has(nameKey(home, nameIn(sc.box))) &&
    !fp.names.has(nameKey(home, sc.name))
  );
}

function moveCommutes(
  oldSure: Tree,
  fp: MineFootprint,
  sc: Extract<Change, { readonly do: "move" }>,
): boolean {
  const home = around(sc.box);
  const leaf = nameIn(sc.box);
  return (
    existingForeignSourceClean(oldSure, fp, sc.box, false) &&
    !fp.names.has(nameKey(home, leaf)) &&
    checkForeignPlacement(oldSure, fp, sc.into ?? home, leaf, sc.place)
  );
}

function removeCommutes(
  oldSure: Tree,
  fp: MineFootprint,
  sc: Extract<Change, { readonly do: "remove" }>,
): boolean {
  const home = around(sc.box);
  return (
    !sc.ifEmpty &&
    existingForeignSourceClean(oldSure, fp, sc.box, false) &&
    !fp.names.has(nameKey(home, nameIn(sc.box))) &&
    !fp.edgeContainers.has(home)
  );
}

function foreignChangeCommutes(oldSure: Tree, fp: MineFootprint, sc: Change): boolean {
  if (changeHasPointers(sc)) {
    return false;
  }
  switch (sc.do) {
    case "set":
      return (
        existingForeignSourceClean(oldSure, fp, sc.box, true) &&
        !fp.restContainers.has(around(sc.box))
      );
    case "rename":
      return renameCommutes(oldSure, fp, sc);
    case "add":
      return checkForeignPlacement(oldSure, fp, sc.into ?? "", sc.box.name, sc.place);
    case "move":
      return moveCommutes(oldSure, fp, sc);
    case "remove":
      return removeCommutes(oldSure, fp, sc);
    case "connect":
    case "disconnect":
      return false;
  }
}

/**
 * Applies an incoming foreign stroke in O(1) `change()` work when it either touches only pages
 * untouched by `mine` or commutes with every waiting stroke in `mine`.
 */
export function tryFastForeignHear(
  oldSure: Tree,
  newSure: Tree,
  moved: Moved,
  stroke: Stroke,
  mine: readonly PendingSlice[],
  alreadyInSure: ReadonlySet<string>,
  currentShown: Tree,
): Tree | undefined {
  if (stroke.beside !== undefined || mine.length === 0 || oldSure.arrows !== newSure.arrows) {
    return undefined;
  }
  const fp = buildMineFootprint(mine, alreadyInSure);
  if (!fp) {
    return undefined;
  }
  const patchedPages = tryPatchUntouchedPages(oldSure, newSure, moved, fp, currentShown);
  if (patchedPages) {
    return patchedPages;
  }
  if (
    stroke.changes.length === 0 ||
    !stroke.changes.every((sc) => foreignChangeCommutes(oldSure, fp, sc))
  ) {
    return undefined;
  }
  const onShown = change(currentShown, stroke.changes);
  return onShown.wrong.length === 0 ? onShown.tree : undefined;
}
