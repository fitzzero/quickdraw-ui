// Where a box is after others have worked on, stroke by stroke. A stroke knows which ones it takes back. So a
// box that was removed and has come back is still the same one.
import { type Moved, now } from "#board/follow";
import type { Did } from "#bones/act";
import { around, isIn, join, nameIn } from "#bones/address";

/** A later stroke after mine, with what it did when known, so ABA cycles never fool undo. */
export interface StepSince {
  readonly id?: string;
  readonly page?: string;
  readonly undoes?: string;
  readonly did?: readonly Did[];
  readonly moved: Moved;
}
export type Since = Moved | StepSince;

export const movedOf = (one: Since): Moved => ("moved" in one ? one.moved : one);

/** The box that a step is about, by the address that it has after it. */
export function targetAtStep({ done }: Did): string | undefined {
  switch (done.do) {
    case "add":
      return join(done.into ?? "", done.box.name);
    case "rename":
      return join(around(done.box), done.name);
    case "move":
      return join(done.into ?? around(done.box), nameIn(done.box));
    case "set":
      return done.box;
    default:
      return undefined;
  }
}

/** The box that a step has moved or given another name, and where it is after that. */
export function ownMoveOf(item: Did): Moved {
  const { done } = item;
  if (done.do !== "rename" && done.do !== "move") {
    return new Map();
  }
  const to = targetAtStep(item) ?? done.box;
  return to === done.box ? new Map() : new Map([[done.box, to]]);
}

/** Where an address points after the rest of a stroke, from this step on, unless a later step removes it. */
function afterSteps(address: string, did: readonly Did[], from: number): string | undefined {
  let path = address;
  for (const item of did.slice(from)) {
    if (item.done.do === "remove" && isIn(path, item.done.box)) {
      return undefined;
    }
    path = now(path, ownMoveOf(item));
  }
  return path;
}

/** Where something that points at a box stands now, or which stroke took its box away. */
export type Spot =
  | { readonly on: string }
  | { readonly by?: string; readonly box: string; readonly part: string };

const isNumberedOf = (candidate: string, base: string): boolean =>
  candidate === base ||
  (candidate.startsWith(`${base} `) && /^\d+$/.test(candidate.slice(base.length + 1)));

function addedAt(did: readonly Did[], box: string): number {
  const [home, name] = [around(box), nameIn(box)];
  for (const match of [
    (into: string, candidate: string) => candidate === name && into === home,
    (_into: string, candidate: string) => candidate === name,
    (_into: string, candidate: string) => isNumberedOf(candidate, name),
  ]) {
    const at = did.findIndex(
      ({ done }) => done.do === "add" && match(done.into ?? "", done.box.name),
    );
    if (at >= 0) {
      return at;
    }
  }
  return -1;
}

/** Where a removed box (or a part inside it) is after the stroke that brought it back, if this is that stroke. */
export function rebornIn(
  box: string,
  strokeId: string | undefined,
  later: Since,
  part = "",
): string | undefined {
  if (strokeId === undefined || !("did" in later) || !later.did || later.undoes !== strokeId) {
    return undefined;
  }
  const at = addedAt(later.did, box);
  const done = later.did[at]?.done;
  return done?.do === "add"
    ? afterSteps(join(done.into ?? "", done.box.name) + part, later.did, at + 1)
    : undefined;
}

/** Moves one pin across one kept stroke or `Moved` map, remembering which stroke deleted its box. */
export function followStep(spot: Spot | string, step: Since): Spot {
  const here: Spot = typeof spot === "string" ? { on: spot } : spot;
  if (!("on" in here)) {
    const again = rebornIn(here.box, here.by, step, here.part);
    return again === undefined ? here : { on: again };
  }
  if (!("did" in step) || !step.did) {
    return { on: now(here.on, movedOf(step)) };
  }
  let address = here.on;
  for (const item of step.did) {
    if (item.done.do === "remove" && isIn(address, item.done.box)) {
      return {
        ...(step.id !== undefined && { by: step.id }),
        box: item.done.box,
        part: address.slice(item.done.box.length),
      };
    }
    address = now(address, ownMoveOf(item));
  }
  return { on: address };
}
/** When this stroke has removed a box, and a later one has brought it back: where it is after that one. */
function comeBack(
  address: string,
  since: readonly Since[],
  at: number,
): { readonly address: string; readonly at: number } | undefined {
  const one = since[at];
  const { did = [], id } = one && "moved" in one ? (one as StepSince) : {};
  let here = address;
  for (const item of did) {
    const { done } = item;
    if (done.do === "remove" && isIn(here, done.box)) {
      const part = here.slice(done.box.length);
      for (let next = at + 1; next < since.length; next++) {
        const again = rebornIn(done.box, id, since[next] as Since, part);
        if (again !== undefined) {
          return { address: again, at: next };
        }
      }
      return undefined;
    }
    here = now(here, ownMoveOf(item));
  }
  return undefined;
}
/**
 * Where an address points after later strokes. What was removed and has come back since then is still the same
 * box. Meanwhile another one can have had its name, and what happened to that one doesn't count.
 */
export function nowSince(address: string, since: readonly Since[]): string {
  let current = address;
  for (let at = 0; at < since.length; at++) {
    const back = comeBack(current, since, at);
    current = back ? back.address : now(current, movedOf(since[at] as Since));
    at = back ? back.at : at;
  }
  return current;
}
