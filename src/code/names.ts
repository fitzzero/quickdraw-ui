// Names as a drawing file has them. There, each begins with a capital letter, because `fill` has small words of its own. On a
// board, everybody writes as they like. So on the way from there into a file, a small name gets a large letter, and whatever
// names a box goes along.
import { around, arrowNow, join, nameIn, seek, short } from "#bones/address";
import { withAddresses, withInside } from "#bones/anew";
import { isSmall, isUndrawn } from "#bones/names";
import type { Box, Tree } from "#bones/tree";

function inLarge(name: string, taken: ReadonlySet<string>): string {
  const large = name.charAt(0).toUpperCase() + name.slice(1);
  // A box called "Row" would show nothing itself. A board makes the same of it when somebody types that.
  const first = isUndrawn({ name: large }) ? `A ${name}` : large;
  let next = first;
  for (let k = 2; taken.has(next.toLowerCase()); k++) {
    next = `${first} ${k}`;
  }
  return next;
}
/** Each box by its address, and the one that it has in the file. */
function* addressesIn(
  boxes: readonly Box[],
  from: string,
  to: string,
): Generator<readonly [from: string, to: string]> {
  // Beside "Save" there is no "save" in any drawing that is in order. In one that isn't, that one gets a number, and nothing is lost.
  const taken = new Set(boxes.flatMap(({ name }) => (isSmall(name) ? [] : [name.toLowerCase()])));
  for (const { name, inside = [] } of boxes) {
    const next = isSmall(name) ? inLarge(name, taken) : name;
    taken.add(next.toLowerCase());
    yield [join(from, name), join(to, next)];
    yield* addressesIn(inside, join(from, name), join(to, next));
  }
}
interface Named {
  /** The drawing with these names. */
  readonly tree: Tree;
  readonly addresses: ReadonlyMap<string, string>;
}
const known = new WeakMap<Tree, Named>();
export function named(tree: Tree): Named {
  const before = known.get(tree);
  if (before) {
    return before;
  }
  const addresses = new Map(addressesIn(tree.boxes, "", ""));
  const now = (address: string): string => addresses.get(address) ?? address;
  const anew = (boxes: readonly Box[], into: string): readonly Box[] =>
    boxes.map((box) => {
      const path = join(into, box.name);
      const next = { ...withAddresses(box, now), name: nameIn(now(path)) };
      return withInside(next, anew(box.inside ?? [], path));
    });
  const arrows = tree.arrows.map((one) => ({ ...one, from: now(one.from), to: now(one.to) }));
  const next = { tree: { boxes: anew(tree.boxes, ""), arrows }, addresses };
  known.set(tree, next);
  return next;
}

/**
 * How the file that `writeCode` writes calls what has this address on the board: a box, by its whole address or a short one, an
 * arrow such as "save -> done", or a state such as "List.empty". It's for whatever stands beside a drawing and names its boxes:
 * the steps of a walk, a note, or a look. What nobody knows stays as it is.
 */
export const addressInCode = (tree: Tree, address: string): string =>
  arrowNow(address, (path) => addressOf(tree, path));
function addressOf(tree: Tree, path: string): string {
  const { addresses, tree: next } = named(tree);
  const whole = addresses.get(path);
  if (whole !== undefined) {
    return whole;
  }
  const box = seek(tree, path);
  if (typeof box === "object") {
    return short(next, addresses.get(box.path) ?? box.path);
  }
  // Behind the last dot can stand a state, and that keeps its small letter.
  const home = around(path);
  return home === "" ? path : join(addressOf(tree, home), nameIn(path));
}
