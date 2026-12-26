// Lays a page out twice, once by the browser and once by our own layout, and compares every box.
import type { Tree } from "#bones/tree";
import type { Part } from "#engine/given";
import { layOut } from "#engine/layout";
import { type Cell, prepare } from "#engine/page";
import type { Skin } from "#skin/skin";
import { sizes } from "#twin/css";
import { newRuler } from "#web/ruler";
import { Twin } from "#web/twin";

type Place = readonly [left: number, top: number, wide: number, high: number];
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
}
/**
 * Both count in 64ths of a pixel, so they agree to the hundredth. But on a screen with 2.6 pixels for
 * each of the page, a browser rounds every line of a text, and that adds up in a long one.
 */
const CLOSE = 0.5;

export class Comparison {
  private readonly root = document.createElement("div");
  private readonly sheet = document.createElement("style");
  private readonly skin: Skin;
  /** It needs a place on a page, or the browser wouldn't lay anything out. */
  constructor(place: HTMLElement, skin: Skin) {
    this.skin = skin;
    this.root.className = "qd";
    place.append(this.sheet, this.root);
  }
  of(tree: Tree, screen: string, values: unknown, wide: number, high: number): Compared {
    const { root, sheet, skin } = this;
    const page = prepare(tree, screen, skin);
    sheet.textContent = sizes(page);
    root.style.cssText = `width:${wide}px;height:${high}px`;
    root.replaceChildren();
    const twin = new Twin(root, page, values);
    layOut(twin.part, newRuler(twin), { wide, high });
    const all = [...boxesOf(twin, twin.part, 0, 0)];
    const worst = all.reduce<Difference | undefined>(
      (sofar, one) => (sofar && sofar.by >= one.by ? sofar : one),
      undefined,
    );
    return { boxes: all.length, worst, differences: all.filter(({ by }) => by > CLOSE) };
  }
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
const placeOf = ({ x, y, w, h }: Part, { at }: Cell): Place => [
  x[at] ?? 0,
  y[at] ?? 0,
  w[at] ?? 0,
  h[at] ?? 0,
];
