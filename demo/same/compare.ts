// Lays a page out twice, once by the browser and once by our own layout, and compares every box. It also
// asks a board where the lines of all words end, because a board has no HTML that it could ask.
import type { Tree } from "#bones/tree";
import type { Part } from "#engine/given";
import { layOut } from "#engine/layout";
import { type Cell, prepare } from "#engine/page";
import type { Skin } from "#skin/skin";
import { sizes } from "#twin/css";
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
    this.root.className = "qd";
    place.append(this.sheet, this.root);
  }
  /** A page in a window of this size, as a browser shows it. */
  open(tree: Tree, screen: string, values: unknown, wide: number, high: number): Twin {
    const { root, sheet, skin } = this;
    const page = prepare(tree, screen, skin);
    sheet.textContent = sizes(page);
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
    return { ...summed([...boxesOf(twin, twin.part, 0, 0)]), texts };
  }
}
export function summed(all: readonly Difference[]): Omit<Compared, "texts"> {
  const worst = all.reduce<Difference | undefined>(
    (sofar, one) => (sofar && sofar.by >= one.by ? sofar : one),
    undefined,
  );
  return { boxes: all.length, worst, differences: all.filter(({ by }) => by > CLOSE) };
}

/** Every box that's there, with both of its places. */
function* boxesOf(twin: Twin, part: Part, left: number, top: number): Generator<Difference> {
  const from = twin.root.getBoundingClientRect();
  for (const cell of part.list.cells) {
    if (!part.isThere[cell.at]) {
      continue;
    }
    const [x, y, wide, high] = placeOf(part, cell);
    if (cell.rows) {
      for (const row of twin.rowsAt(part, cell.at)) {
        yield* boxesOf(twin, row, left + x + row.left, top + y + row.top);
      }
      continue;
    }
    const rect = twin.elementAt(part, cell.at).getBoundingClientRect();
    const ours: Place = [left + x, top + y, wide, high];
    const browser: Place = [rect.left - from.left, rect.top - from.top, rect.width, rect.height];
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
