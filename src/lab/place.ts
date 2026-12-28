// Where one sees a part on the pages of its drawing. There, it's as large as it is meant to be.
import { freeName } from "#board/fit";
import { NO_STATES, seeing } from "#board/states";
import { find, isIn, join, nameIn, partAt, whole } from "#bones/address";
import { asIn, insideAs } from "#bones/shown-as";
import type { Box, Tree } from "#bones/tree";
import { type Cell, isLifted, type Page } from "#engine/page";
import { type Alone, type Device, PHONE, SIZES, UNSAID } from "#lab/alone";
import type { Look } from "#lab/looks";

/** A box on a page, and what one looks at there to see it. */
export interface Place extends Pick<Look, "open" | "states"> {
  readonly tree: Tree;
  readonly page: string;
  /** Its address on this page. In something that the page repeats, that's not where it's written. */
  readonly at: string;
}
/**
 * All places where one sees a part on such a device: first on the page on which it's written, then wherever another one shows
 * it. The last one is a page with nothing else on it, for a part that no such page shows.
 */
export function* placesOf({ tree, path }: Alone, device: Device): Generator<Place> {
  const isFor = ({ kind, wide = SIZES.desk.wide }: Box): boolean =>
    kind === "screen" && wide <= PHONE === (device === "phone");
  const pages = tree.boxes.filter(isFor).map(({ name }) => name);
  const isHome = (page: string): boolean => isIn(path, page);
  for (const page of [...pages.filter(isHome), ...pages.filter((one) => !isHome(one))]) {
    for (const { at, through } of waysTo(tree, path, { at: page, through: [page], as: [] })) {
      const isOnTop = (one: string): boolean => whole(tree, find(tree, one).box).over !== undefined;
      const states = through.reduce((so, one) => seeing(tree, so, one), NO_STATES);
      yield { tree, page, at, states, open: through.filter(isOnTop) };
    }
  }
  const [name, own] = [freeName("Page", tree.boxes, []), nameIn(path)];
  const page: Box = { name, kind: "screen", inside: [{ ...UNSAID, name: own, same: path }] };
  yield {
    ...{ tree: { ...tree, boxes: [...tree.boxes, page] }, page: name, at: join(name, own) },
    ...{ states: NO_STATES, open: [] },
  };
}
interface Way {
  /** The address of a box on the page. */
  readonly at: string;
  /** Where all boxes are written that one comes through on the way there. The last one is that box itself. */
  readonly through: readonly string[];
  /** The states in which one always sees all that is around it. */
  readonly as: readonly string[];
}
/** All ways to a box on a page. What the page repeats can have it in there, also more than once. */
function* waysTo(tree: Tree, path: string, way: Way): Generator<Way> {
  const { at, through } = way;
  const written = through.at(-1) ?? at;
  if (shows(tree, written, path)) {
    yield way;
    return;
  }
  const { box } = find(tree, written);
  const [inside, as] = [partAt(tree, written, box), asIn(whole(tree, box), way.as)];
  for (const { box: kid } of insideAs(tree, box, as).all) {
    const { name } = kid;
    yield* waysTo(tree, path, {
      at: join(at, name),
      through: [...through, join(inside, name)],
      as,
    });
  }
}
/** Whether it's that box, or one that repeats it. */
function shows(tree: Tree, written: string, path: string): boolean {
  const { same } = find(tree, written).box;
  return written === path || (same !== undefined && shows(tree, find(tree, same).path, path));
}

/** The box at an address on a page, and whether something else than what is in it says how high it is. */
export interface There {
  /** Its number on the page. In a list, each row has it. */
  readonly id: number;
  readonly isHeld: boolean;
}
export function boxOn(page: Page, at: string): There | undefined {
  let { cells } = page;
  let cell: Cell | undefined = cells[0];
  for (const name of at.split(".").slice(1)) {
    if (cell?.rows) {
      ({ cells } = cell.rows);
      [cell] = cells;
    }
    const around: number | undefined = cell?.at;
    cell = cells.find((one) => one.within === around && one.box.name === name);
  }
  return cell && { id: (cell.rows?.cells[0] ?? cell).id, isHeld: isHeld(cells, cell) };
}
/** A row gets no higher by itself. So it always keeps the height that it has there. */
function isHeld(cells: readonly Cell[], cell: Cell): boolean {
  const { up, box, sits, along } = cell;
  const isBelow = cells[up]?.along === 1 && !isLifted(cell);
  const isStretched = isBelow ? box.rest === true : sits[1] === "fill";
  return isStretched || box.high !== undefined || along === 0;
}
