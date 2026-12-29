// Finds boxes on random drawings, whoever asks for what, and in whatever order. The first few who ask get theirs without a list, and
// nobody may notice when there is one.
import { expect, it } from "vitest";
import { entriesIn, entryAt, fits, isIn, join, short } from "#bones/address";
import { pointingInto } from "#bones/edit";
import { forget } from "#bones/remembered";
import { pointsOf } from "#bones/resolve";
import { type Box, entries, entriesOf, type Entry, type Tree } from "#bones/tree";
import { Dice } from "#board/robot";

/** With so few of them, two neighbors often have the same name. That can be, as long as a drawing isn't in order. */
const NAMES = ["Save", "Row", "Row 1", "Ro", "List"];
const some = <T>(dice: Dice, most: number, make: () => T): readonly T[] =>
  Array.from({ length: dice.below(most + 1) }, make);
const randomAddress = (dice: Dice): string =>
  [dice.pick(NAMES), ...some(dice, 3, () => dice.pick(NAMES))].join(".");
/** A drawing as somebody has written it. One and the same box can stand in several places. */
function randomTree(dice: Dice): Tree {
  const made: Box[] = [];
  const boxes = (depth: number): readonly Box[] =>
    some(dice, 5, () => {
      if (made.length > 0 && dice.next() < 0.1) {
        return dice.pick(made);
      }
      const near = (): Box["near"] =>
        some(dice, 2, () => ({ side: "below", to: randomAddress(dice) }) as const);
      const box: Box = {
        name: dice.pick(NAMES),
        ...(dice.next() < 0.1 && { over: randomAddress(dice) }),
        ...(dice.next() < 0.1 && { same: randomAddress(dice) }),
        ...(dice.next() < 0.1 && { near: near() ?? [] }),
        ...(depth < 4 && dice.next() < 0.6 && { inside: boxes(depth + 1) }),
      };
      made.push(box);
      return box;
    });
  return { boxes: boxes(0), arrows: [] };
}
/** The address of a box, or one that nobody has. Often a short one, with some of its names left out. */
function wanted(dice: Dice, all: readonly Spot[]): string {
  const isThere = all.length > 0 && dice.next() < 0.7;
  const names = (isThere ? dice.pick(all).path : randomAddress(dice)).split(".");
  const isWhole = dice.next() < 0.5;
  return names.filter((_, k) => isWhole || k === names.length - 1 || dice.next() < 0.5).join(".");
}

interface Spot {
  readonly box: Box;
  readonly path: string;
}
/** Another way to find a box, slow and simple: list all of them each time, and look at every one. */
const spotsIn = (boxes: readonly Box[], into = ""): readonly Spot[] =>
  boxes.flatMap((box) => {
    const path = join(into, box.name);
    return [{ box, path }, ...spotsIn(box.inside ?? [], path)];
  });
/** Those of the page that a whole address begins with. */
const spotsNear = ({ boxes }: Tree, path: string): readonly Spot[] =>
  spotsIn(boxes.filter(({ name }) => name === path.split(".")[0]).slice(0, 1));
const slowlyAt = (tree: Tree, path: string): readonly Spot[] =>
  spotsNear(tree, path)
    .filter((one) => one.path === path)
    .slice(-1);
function slowlyIn(tree: Tree, path: string): readonly Spot[] {
  const found = slowlyAt(tree, path);
  return found[0]?.box.inside ? spotsNear(tree, path).filter((one) => isIn(one.path, path)) : found;
}
/** Names in between can be left out. */
function slowlyFits({ boxes }: Tree, address: string): readonly Spot[] {
  const between = "(?:.*\\.)?";
  const like = new RegExp(`^${between}${address.split(".").join(`\\.${between}`)}$`);
  return spotsIn(boxes).filter(({ path }) => like.test(path));
}
function slowlyShort(tree: Tree, path: string): string {
  const [last = "", ...outer] = path.split(".").reverse();
  const isFor = (address: string): boolean =>
    slowlyFits(tree, address).every((one) => isIn(one.path, path));
  return [last, ...outer.map((name) => `${name}.${last}`)].find(isFor) ?? path;
}
const slowlyInto = ({ boxes }: Tree, path: string): readonly Spot[] =>
  spotsIn(boxes).filter(({ box }) => pointsOf(box).some(({ to }) => isIn(to, path)));

type Asked<T> = (tree: Tree, path: string) => T;
/** What somebody can ask for, and the same in the slow way. */
const ASKS: readonly (readonly [
  what: string,
  is: Asked<readonly Entry[]>,
  was: Asked<readonly Spot[]>,
])[] = [
  ["entryAt", (tree, path) => [entryAt(tree, path) ?? []].flat(), slowlyAt],
  ["entriesIn", entriesIn, slowlyIn],
  ["fits", (tree, path) => [...fits(tree, path)], slowlyFits],
  ["pointingInto", pointingInto, slowlyInto],
  // Whoever wants all of them gets a list. From then on, everybody else uses that as well.
  ["entries", entries, ({ boxes }) => spotsIn(boxes)],
];

/** What is wrong with the answers on this drawing, if anything is. */
function faultsOn(tree: Tree, dice: Dice): readonly string[] {
  const all = spotsIn(tree.boxes);
  const numbers = new Map(all.map(({ box }, k) => [box, k]));
  const say = (spots: readonly Spot[]): string =>
    spots.map(({ box, path }) => `${numbers.get(box)} ${path}`).join(", ");
  const given = new Set<Entry>();
  // On half of the drawings nobody wants a list. There, one comes when somebody has asked often enough, or none does.
  const asks = dice.pick([ASKS, ASKS.slice(0, -1)]);
  const faults = Array.from({ length: dice.pick([5, 20, 60]) }).flatMap(() => {
    const [path, [what, ask, askSlowly]] = [wanted(dice, all), dice.pick(asks)];
    const [is, was] = [ask(tree, path), askSlowly(tree, path)];
    is.forEach((one) => given.add(one));
    return [
      ...(say(is) === say(was) ? [] : [`${what} ${path} is ${say(is)}, and not ${say(was)}`]),
      ...(short(tree, path) === slowlyShort(tree, path) ? [] : [`${path} is too short`]),
    ];
  });
  const listed = new Set(entries(tree));
  const isTwice = (one: Entry | undefined): boolean => one !== undefined && !listed.has(one);
  return [
    ...faults,
    ...[...given].flatMap((one) =>
      isTwice(one) || isTwice(one.parent) ? [`${one.path} has two entries`] : [],
    ),
    ...tree.boxes.flatMap((page) =>
      new Set(entriesOf(page)).size < entriesOf(page).length ? ["two boxes have one entry"] : [],
    ),
  ];
}

it("gives the same answers as a look at every box, and a box the same entry each time", () => {
  const dice = new Dice(1);
  const trees = Array.from({ length: 300 }, () => randomTree(dice));
  const failed = trees.flatMap((tree) => faultsOn(tree, dice));
  expect(failed.slice(0, 3)).toEqual([]);
  // Whoever needs the memory lets go of all that. Then it's worked out again.
  trees.forEach(({ boxes }) => boxes.forEach(forget));
  expect(trees.flatMap((tree) => faultsOn(tree, dice)).slice(0, 3)).toEqual([]);
  const twins = trees.filter(({ boxes }) => {
    const paths = spotsIn(boxes).map(({ path }) => path);
    return new Set(paths).size < paths.length;
  });
  expect(twins.length).toBeGreaterThan(150);
});
