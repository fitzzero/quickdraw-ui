// Where a new text for a field goes: its label, a hint, or what is wrong with it. A board asks here for its buttons, and whoever writes
// a line needn't say it.
import { around, entryAt } from "#bones/address";
import { listIn, pointingInto, type Where } from "#bones/edit";
import { canBeFor, fieldFor } from "#bones/fields";
import { type Box, type Entry, isMistake, type Tree } from "#bones/tree";

/**
 * Beside a button, there is no room for more words. So a text for a field in a row goes above that row or below it. But whatever
 * belongs to one of many, to a state or to something on top stays in there with its field. This is the box that it goes to.
 */
function outOfRows(tree: Tree, path: string): string {
  let at = path;
  for (;;) {
    const home = entryAt(tree, around(at));
    const { row, many, over, onlyIn } = home?.box ?? {};
    if (!home?.parent || !row || (many ?? over ?? onlyIn) !== undefined) {
      return at;
    }
    at = home.path;
  }
}

/** A box and a place in there, as a change says it. */
export interface Spot {
  readonly into: string;
  readonly place: Where;
}
/** Where a text for the field at this path goes: right above it, or right below it. `others` stand in the same box already. */
export function besideAt(
  tree: Tree,
  path: string,
  isBelow: boolean,
): { readonly spot: Spot; readonly others: readonly Box[] } {
  const beside = outOfRows(tree, path);
  const into = around(beside);
  const spot = { into, place: isBelow ? { after: beside } : { before: beside } };
  return { spot, others: listIn(tree, into) };
}
/**
 * The first text is the label and goes above the field, unless it says what is wrong. All others go below it. Nothing comes back for a
 * box that is for no field, or when nobody knows which one is meant.
 */
export function besideField(tree: Tree, text: Box): Spot | undefined {
  const { name, for: address = "" } = text;
  const field =
    address !== "" && canBeFor(text) && fieldFor(tree, address, { path: name, box: text });
  if (typeof field !== "object") {
    return undefined;
  }
  const isOther = ({ box }: Entry): boolean => box.for === field.path && !isMistake(box);
  const isBelow = isMistake(text) || pointingInto(tree, field.path).some(isOther);
  return besideAt(tree, field.path, isBelow).spot;
}
