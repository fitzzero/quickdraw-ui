// Makes a part out of a box: it goes to the board itself, and its old place shows it from there. On no page, anything looks
// different after that. So nobody draws a library a second time: it's lifted out of the pages.
import type { Change } from "#bones/act";
import { around, entryAt, isIn, join, whole } from "#bones/address";
import { listIn, placeOf, pointingInto } from "#bones/edit";
import { isUndrawn } from "#bones/names";
import { type Arrow, type Box, type Entry, type Facts, isPart, type Tree } from "#bones/tree";
import { freeName } from "#board/fit";
import { mapBox, now } from "#board/follow";
import { tiedAsSeen } from "#board/ties";
import { Work } from "#board/work";

/** What a box says about its place on the page. That stays there, and all else goes into the part. */
const PLACE = ["at", "rest", "many", "turned", "placed", "onlyIn", "over", "near"] as const;
/** The last two are about other boxes. */
const [OWN, TIES] = [PLACE.slice(0, -2), PLACE.slice(-2)];
type Fact = (typeof PLACE)[number];

export interface Lifted {
  readonly changes: readonly Change[];
  /** What the part is called on the board. */
  readonly part: string;
}
/**
 * Whether a box can become a part. A page stands on the board itself, and one that shows a part has it already. A row that
 * nobody drew would be a box from then on, so it needs a name first. And a text for a field is only for that one.
 */
export function canLift(tree: Tree, path: string): boolean {
  const box = path.includes(".") ? entryAt(tree, path)?.box : undefined;
  const isApart = box !== undefined && (box.same ?? box.for) === undefined;
  return isApart && !isPart(box.kind) && !isUndrawn(box);
}
/**
 * Nothing comes back for what can't become a part. Nor when a page would look different after that: where another box shows this
 * one as well, a menu at a button in here would go to the button in there. An address means the first of them, and no drawing can
 * say that it's about the other one.
 */
export function lift(tree: Tree, path: string): Lifted | undefined {
  if (!canLift(tree, path)) {
    return undefined;
  }
  const first = goUp(tree, path, []);
  // Somebody else can show a menu from here together with its button, and can't say themselves where it stands. Then the
  // part goes on saying that.
  const { changes, part, lost } = first.lost.length > 0 ? goUp(tree, path, first.lost) : first;
  return lost.length > 0 ? undefined : { changes, part };
}
/** `says` has the facts about its place that the part goes on saying. Returns those that somebody else needs from it. */
function goUp(
  tree: Tree,
  path: string,
  says: readonly Fact[],
): Lifted & { readonly lost: readonly Fact[] } {
  const work = new Work(tree);
  const box = work.boxAt(path);
  const own = pick(box, PLACE);
  const goes = Object.keys(own).filter((fact) => !says.some((one) => one === fact));
  work.set(path, {}, goes as Fact[]);
  const into = around(path);
  const others = listIn(tree, into).filter((one) => one.name !== box.name);
  const part = freeName(box.name, tree.boxes, others);
  if (part !== box.name) {
    work.do({ do: "rename", box: path, name: part });
  }
  work.do({ do: "move", box: join(into, part), into: "", place: "last" });
  // By now, whoever has shown the box shows the part.
  const shown = { ...own, name: box.name, same: part };
  work.do({ do: "add", into, box: shown, place: placeOf(tree, path) });
  leadBack(work, tree, path, part);
  const moved = new Map([[path, part]]);
  const users = usersOf(tree, path).map((user) => [user, anew(tree, user, moved)] as const);
  const lost = users.flatMap(([user, was]) => {
    // A page can stand at anything. Where a box on a page stands is looked at once all of them are there.
    const isPage = !user.path.includes(".");
    return keep(work, user, was, isPage ? PLACE.filter((fact) => fact !== "onlyIn") : OWN);
  });
  tiedAsSeen(tree, work.tree).forEach((one) => work.try(one));
  // A menu can be on a page without its button. It's only as large as what is in it there as well, because it says "below".
  const alone = users.flatMap(([user, was]) => keep(work, user, was, ["near"]));
  const isLoose = tiedAsSeen(tree, work.tree).length > 0;
  return { changes: work.changes, part, lost: [...lost, ...alone, ...(isLoose ? TIES : [])] };
}
/**
 * On its page, a press still opens the menu there, and a text for the field still means that place. So whatever leads to
 * the box from outside leads to its old place. When several arrows begin at the same box, their order counts, so all of
 * them are drawn again from there on.
 */
function leadBack(work: Work, tree: Tree, path: string, part: string): void {
  for (const { path: at, box } of pointingInto(tree, path)) {
    if (box.for === path && !isIn(at, path)) {
      work.set(at, { for: path });
    }
  }
  const isLed = ({ from, to }: Arrow): boolean => to === path && !isIn(from, path);
  const seen = new Set<string>();
  for (const arrow of tree.arrows) {
    if (isLed(arrow) || seen.has(arrow.from)) {
      const to = isIn(arrow.to, path) ? part + arrow.to.slice(path.length) : arrow.to;
      work.do({ do: "disconnect", arrow: { ...arrow, to } });
      work.do({ do: "connect", arrow: { ...arrow, to: isLed(arrow) ? path : to } });
      seen.add(arrow.from);
    }
  }
}
const pick = (box: Box, names: readonly Fact[]): Facts =>
  Object.fromEntries(names.flatMap((name) => (box[name] === undefined ? [] : [[name, box[name]]])));

/** Whoever shows this box, or shows it through another one, each after the one that it shows. */
function usersOf(tree: Tree, path: string): readonly Entry[] {
  const own = pointingInto(tree, path).filter(({ box }) => box.same === path);
  return own.flatMap((one) => [one, ...usersOf(tree, one.path)]);
}
/** All that was known about such a box, with the addresses that all of that has now. */
const anew = (before: Tree, { box }: Entry, moved: ReadonlyMap<string, string>): Box =>
  mapBox({ ...whole(before, box), inside: [] }, (address) => now(address, moved));
/** What it had from there, and doesn't get any more, it says itself. Returns what it can't say. */
function keep(work: Work, { path }: Entry, was: Box, facts: readonly Fact[]): readonly Fact[] {
  const is = whole(work.tree, work.boxAt(path));
  return facts.filter(
    (fact) =>
      was[fact] !== undefined && is[fact] === undefined && !work.add(path, { [fact]: was[fact] }),
  );
}
