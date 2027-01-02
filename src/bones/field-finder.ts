// Which field, which choice, which slider or which switch a text is for, and why it can't be for one: `Email label: text
// "E-mail address", for Email`.
import { entryAt, fits, isIn, outerOf, seek, short } from "#bones/address";
import { canHaveLabel } from "#bones/fields";
import { onPage } from "#bones/on-page";
import { type Box, type Entry, topOf, type Tree } from "#bones/tree";

/** A box, and each part that it repeats. While somebody reads a drawing, that can still lead nowhere, or to itself. */
function partsOf(tree: Tree, box: Box): readonly Box[] {
  const all = new Set([box]);
  for (const { same } of all) {
    const part = same === undefined ? undefined : seek(tree, same);
    if (typeof part === "object") {
      all.add(part.box);
    }
  }
  return [...all];
}
/** The same for a part that is used again: it's what that part is. */
const canBeMeant = (tree: Tree, box: Box): boolean =>
  canHaveLabel(partsOf(tree, box).at(-1) ?? box);
/** The box of which there are many, and that this one is or stands in. */
function rowOf(tree: Tree, entry: Entry): Entry | undefined {
  let one: Entry | undefined = entry;
  while (one && !partsOf(tree, one.box).some(({ many }) => many)) {
    one = one.parent;
  }
  return one;
}

/** So many of them are named at most. */
const FEW = 6;

/**
 * Finds them for all texts of one drawing. Thousands can ask at once, because in a list each row has its own `Phone`. So whoever reads
 * or writes a drawing makes one of these for it, and lets go of it after that. Then each name is looked for once, and each page is
 * looked through once.
 */
export class FieldFinder {
  private readonly tree: Tree;
  /** For each address the fields that it fits, by every box that they stand in. All of them stand in the drawing itself. */
  private readonly homes = new Map<string, ReadonlyMap<Entry | undefined, readonly Entry[]>>();
  /** Which one of these is meant. A sentence can name thousands of them, so there is only one of it for all who ask. */
  private readonly meant = new Map<readonly Entry[], Entry | string>();
  /** What there is on a page. */
  private readonly known = new Map<Box, string>();
  constructor(tree: Tree) {
    this.tree = tree;
  }

  /**
   * The field, the choice, the slider or the switch that a text is for by this address. A whole address on the same page
   * or from the top means the box there. Otherwise the nearest box that is called so wins, falling back to an exact path
   * elsewhere, because on two pages or on the board there can be a field with the same name. Nothing else can be meant, so
   * nobody has to say which of them it is. Nothing comes back when there is none, and a sentence when two are equally near.
   */
  find(address: string, from: Entry): Entry | string | undefined {
    const exact = this.exactAt(address);
    if (exact && (!from.parent || topOf(exact) === topOf(from))) {
      return exact;
    }
    const homes = this.homesOf(address);
    let home = from.parent;
    while (home && !homes.has(home)) {
      home = home.parent;
    }
    if (!home && exact) {
      return exact;
    }
    const near = homes.get(home);
    if (!near) {
      return undefined;
    }
    const paths = (): string => near.map(({ path }) => path).join(", ");
    const found =
      this.meant.get(near) ?? outerOf(near) ?? `"${address}" fits ${near.length} boxes: ${paths()}`;
    this.meant.set(near, found);
    return found;
  }
  private exactAt(address: string): Entry | undefined {
    const exact = entryAt(this.tree, address);
    return exact && canBeMeant(this.tree, exact.box) ? exact : undefined;
  }
  private homesOf(address: string): ReadonlyMap<Entry | undefined, readonly Entry[]> {
    const before = this.homes.get(address);
    if (before) {
      return before;
    }
    const homes = new Map<Entry | undefined, Entry[]>();
    const add = (home: Entry | undefined, one: Entry): void => {
      const others = homes.get(home);
      if (others) {
        others.push(one);
      } else {
        homes.set(home, [one]);
      }
    };
    for (const one of fits(this.tree, address)) {
      if (canBeMeant(this.tree, one.box)) {
        for (let home: Entry | undefined = one; home; home = home.parent) {
          add(home, one);
        }
        add(undefined, one);
      }
    }
    this.homes.set(address, homes);
    return homes;
  }

  /** The shortest address by which a text finds the field at this path. So on each of two pages, "for Email" means its own one. */
  short(path: string, from: Entry): string {
    const names = path.split(".");
    const last = names.pop() ?? path;
    const tries = [last, ...names.map((name) => `${name}.${last}`).reverse()];
    const isIt = (found: ReturnType<FieldFinder["find"]>): boolean =>
      typeof found === "object" && found.path === path;
    return tries.find((address) => isIt(this.find(address, from))) ?? path;
  }

  /** Which fields, choices, sliders and switches there are on the page of a text, for whoever has named none of them. */
  beside(from: Entry): string {
    const { box: page } = topOf(from);
    const known = this.known.get(page) ?? this.listed(page);
    this.known.set(page, known);
    return known;
  }
  private listed(page: Box): string {
    const all = [...onPage(page).those((box) => canBeMeant(this.tree, box))];
    const names = all.slice(0, FEW).map(({ path }) => short(this.tree, path));
    const more = all.length > FEW ? ` and ${all.length - FEW} more` : "";
    return names.length === 0
      ? "There's no field, no choice, no slider and no switch on this page"
      : `The fields, choices, sliders and switches on this page: ${names.join(", ")}${more}`;
  }

  /** Why a text can't be for this box, if it can't. */
  whyNot(from: Entry, other: Entry): string | undefined {
    const { tree } = this;
    if (!canBeMeant(tree, other.box)) {
      return `"${other.box.name}" is no field, no choice, no slider and no switch. ${this.beside(from)}`;
    }
    const isOne = !isIn(other.path, topOf(from).path) || rowOf(tree, from) === rowOf(tree, other);
    return isOne
      ? undefined
      : `"${from.box.name}" can't be for "${other.box.name}". Both have to stand in the same row of a list, or in none`;
  }
}
