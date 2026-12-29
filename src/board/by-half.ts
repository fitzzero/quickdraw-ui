// A page that is too old for its board reads that only by half. Whatever it can't do there goes to the server as somebody has
// drawn it, because that one knows what each box really is.
import { freeName } from "#board/fit";
import { type AppliedStep, priorOfDone, type TrackedChange, trackedOfDid } from "#board/steps";
import type { Change, Did } from "#bones/act";
import { around, entryAt, isIn, join, nameIn } from "#bones/address";
import type { Tree } from "#bones/tree";

/** What the others behind it have to know of a change that only the server can do. */
export function asIfDone(one: Change): AppliedStep {
  const { added, inv } = priorOfDone(one) ?? {};
  return {
    ...(added !== undefined && { added }),
    ...(inv && { moved: new Map([...inv].map(([to, from]) => [from, to])) }),
  };
}
/** What goes to the server of what was done here. On such a board, some of a change can look as if it was so already. */
export const goesOf = (one: Change, did: readonly Did[]): readonly TrackedChange[] =>
  one.do === "set" ? [{ change: one }] : trackedOfDid(did);

/** The box in which a change gives something a name that somebody there can have already. */
const homeOf = (one: Change): string =>
  one.do === "add" || one.do === "move"
    ? (one.into ?? "")
    : one.do === "rename"
      ? around(one.box)
      : "";
/** The same change with the next number at its name. What comes behind it still means that box by the name that it had. */
function withNext(tree: Tree, { change, prior }: TrackedChange): readonly TrackedChange[] {
  const home = homeOf(change);
  const there = home === "" ? tree.boxes : (entryAt(tree, home)?.box.inside ?? []);
  const next = (name: string): string => freeName(name, [{ name }], there);
  if (change.do === "add") {
    return [{ change: { ...change, box: { ...change.box, name: next(change.box.name) } }, prior }];
  }
  if (change.do === "rename") {
    return [{ change: { ...change, name: next(change.name) }, prior }];
  }
  if (change.do !== "move") {
    return [{ change, prior }];
  }
  const was = nameIn(change.box);
  const [name, box] = [next(was), join(around(change.box), next(was))];
  return [
    ...trackedOfDid([{ done: { do: "rename", box: change.box, name }, back: [], says: "" }]),
    { change: { ...change, box }, prior: { inv: new Map([[join(home, was), box]]) } },
  ];
}
/**
 * What goes out after the server has said that a name is taken, although this page knows nobody who has it. So it tries the next
 * number: first where it can't read one of the boxes that this is about, and without such a box at every name.
 */
export function renumbered(tracked: readonly TrackedChange[], tree: Tree): TrackedChange[] {
  const added: string[] = [];
  const all = tracked.map((one) => {
    const { change, prior } = one;
    const about = [homeOf(change), "box" in change && change.do !== "add" ? change.box : ""];
    // Nobody else has a name in a box that is new itself.
    const isOwn = about.some((path) => added.some((own) => isIn(path, own)));
    const isSeen = about.every((path) => path === "" || entryAt(tree, path) !== undefined);
    added.push(...(prior?.added === undefined ? [] : [prior.added]));
    return { one, isOwn, isSeen };
  });
  const isUnseen = all.some(({ isOwn, isSeen }) => !isOwn && !isSeen);
  return all.flatMap(({ one, isOwn, isSeen }) =>
    isOwn || (isSeen && isUnseen) ? [one] : withNext(tree, one),
  );
}
