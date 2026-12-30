// Lays a page out twice, once by the browser and once by our own layout, and compares every box. It also
// asks a board where the lines of all words end, because a board has no HTML that it could ask.
import type { Tree } from "#bones/tree";
import type { Part } from "#engine/given";
import { layOut } from "#engine/layout";
import { type Cell, prepare } from "#engine/page";
import type { Skin } from "#skin/skin";
import { sizes } from "#twin/css";
import { KIT } from "#marks-kit";
import { newRuler } from "#web/ruler";
import { Twin } from "#web/twin";
import { newBoard, type Text, textsOf } from "./texts";

export type { Text } from "./texts";

export type Place = readonly [left: number, top: number, wide: number, high: number];
export interface Difference {
  readonly box: string;
  /** How far apart the two are, in pixels. */
  readonly by: number;
  readonly browser: Place;
  readonly ours: Place;
}
export interface Compared {
  readonly boxes: number;
  /** The box that is the furthest off. */
  readonly worst: Difference | undefined;
  readonly differences: readonly Difference[];
  readonly texts: readonly Text[];
}
/**
 * Both count in 64ths of a pixel, so they agree to the hundredth. But on a screen with 2.6 pixels for
 * each of the page, a browser rounds every line of a text, and that adds up in a long one.
 */
const CLOSE = 0.5;

export class Comparison {
  private readonly root = document.createElement("div");
  private readonly sheet = document.createElement("style");
  private readonly board = newBoard();
  private readonly skin: Skin;
  /** It needs a place on a page, or the browser wouldn't lay anything out. */
  constructor(place: HTMLElement, skin: Skin) {
    this.skin = skin;
    // Whatever a look has turned lies flat. At an angle, one sees another size than the one that a box has.
    this.root.className = "qd flat";
    place.append(this.sheet, this.root);
  }
  /** A page in a window of this size, as a browser shows it. */
  open(tree: Tree, screen: string, values: unknown, wide: number, high: number): Twin {
    const { root, sheet, skin } = this;
    const page = prepare(tree, screen, skin);
    // Those for words that stand out come along, whether there are any or not.
    const [marks] = KIT.sheets(page, undefined, (rules) => rules);
    sheet.textContent = `${sizes(page)}\n${marks}`;
    this.resize(wide, high);
    root.replaceChildren();
    return new Twin(root, page, values);
  }
  resize(wide: number, high: number): void {
    this.root.style.cssText = `width:${wide}px;height:${high}px`;
  }
  of(tree: Tree, screen: string, values: unknown, wide: number, high: number): Compared {
    const twin = this.open(tree, screen, values, wide, high);
    const ruler = newRuler(twin);
    layOut(twin.part, ruler, { wide, high });
    const texts = [...textsOf(twin, [ruler, this.board], twin.part)];
    const all = [...boxesOf(twin, twin.part)];
    if (writeIn(twin)) {
      // It's the same ruler, so whatever it still knows from before has to be true.
      layOut(twin.part, ruler, { wide, high });
      all.push(...boxesOf(twin, twin.part));
    }
    return { ...summed(all), texts };
  }
}
/** Somebody writes two lines more into each field that grows. Says whether any of them is higher by that. */
function writeIn(twin: Twin): boolean {
  const { root, fields } = twin;
  for (const field of root.querySelectorAll("textarea")) {
    const spot = twin.boxAt(field.parentElement);
    if (spot && fields.grows(spot)) {
      field.value += "\nand\nmore";
      fields.note(spot);
    }
  }
  return fields.hasGrown();
}
export function summed(all: readonly Difference[]): Omit<Compared, "texts"> {
  const worst = all.reduce<Difference | undefined>(
    (sofar, one) => (sofar && sofar.by >= one.by ? sofar : one),
    undefined,
  );
  return { boxes: all.length, worst, differences: all.filter(({ by }) => by > CLOSE) };
}

/**
 * Safari scrolls by whole pixels. When the sizes aren't whole ones, a list that opens at its end can stop one before that,
 * and nobody gets any further. Then all in it stands a pixel off, although both have laid it out the same way.
 */
const stoppedIn = ({ root }: Twin): readonly Element[] =>
  [...root.querySelectorAll(".v")].filter((view) => view.scrollLeft + view.scrollTop === -1);
/** So far off that is for an element, across and down. */
const offBy = (element: Element, stopped: readonly Element[]): readonly [number, number] =>
  stopped
    .filter((view) => view.contains(element))
    .reduce(([x, y], view) => [x + view.scrollLeft, y + view.scrollTop], [0, 0]);
/** Every box that's there, with both of its places. */
function* boxesOf(
  twin: Twin,
  part: Part,
  left = 0,
  top = 0,
  stopped = stoppedIn(twin),
): Generator<Difference> {
  const from = twin.root.getBoundingClientRect();
  for (const cell of part.list.cells) {
    if (!part.isThere[cell.at]) {
      continue;
    }
    const [x, y, wide, high] = placeOf(part, cell);
    if (cell.rows) {
      for (const row of twin.rowsAt(part, cell.at)) {
        yield* boxesOf(twin, row, left + x + row.left, top + y + row.top, stopped);
      }
      continue;
    }
    const element = twin.elementAt(part, cell.at);
    const rect = element.getBoundingClientRect();
    const [across, down] = offBy(element, stopped);
    const [atX, atY] = [rect.left - from.left + across, rect.top - from.top + down];
    const ours: Place = [left + x, top + y, wide, high];
    const browser: Place = [atX, atY, rect.width, rect.height];
    const by = Math.max(...browser.map((size, k) => Math.abs(size - (ours[k] ?? 0))));
    yield { box: cell.box.name, by, browser, ours };
  }
}
export const placeOf = ({ x, y, w, h }: Part, { at }: Cell): Place => [
  x[at] ?? 0,
  y[at] ?? 0,
  w[at] ?? 0,
  h[at] ?? 0,
];
