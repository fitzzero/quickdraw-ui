// Lays a page out twice, once by the browser and once by our own layout, and compares every box. It also
// asks a board where the lines of all words end, because a board has no HTML that it could ask.
import { type BoardRuler, type Line, newRuler as newBoardRuler } from "#board/letters";
import type { Tree } from "#bones/tree";
import type { Part } from "#engine/given";
import { layOut } from "#engine/layout";
import { type Cell, prepare } from "#engine/page";
import type { Skin } from "#skin/skin";
import { sizes } from "#twin/css";
import { newRuler, type WebRuler } from "#web/ruler";
import { Twin } from "#web/twin";
import { newWidths } from "#web/widths";

export type Place = readonly [left: number, top: number, wide: number, high: number];
export interface Difference {
  readonly box: string;
  /** How far apart the two are, in pixels. */
  readonly by: number;
  readonly browser: Place;
  readonly ours: Place;
}
/** Words in a box, as the page has them and as a board has them. */
export interface Text {
  readonly words: string;
  /** Whether every line ends at the same letter. */
  readonly isSame: boolean;
  /** How far apart the two are about how wide the words are in one piece. */
  readonly by: number;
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
/** In less room than this, hardly a word fits, and every browser does something else then. */
const LEAST = 60;

export class Comparison {
  private readonly root = document.createElement("div");
  private readonly sheet = document.createElement("style");
  private readonly board = newBoardRuler(newWidths());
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
    return { ...summed([...boxesOf(twin, twin.part)]), texts };
  }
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

/**
 * All words that are there and stand in lines. Those in a field are always one, whatever it says. And those of a picture are
 * only heard, because one sees no more than their first letter.
 */
function* textsOf(
  twin: Twin,
  [page, board]: readonly [WebRuler, BoardRuler],
  part: Part,
): Generator<Text> {
  for (const { at, box, holds, look } of part.list.cells) {
    const words = part.words[at] ?? "";
    const room = (part.w[at] ?? 0) - look.padX * 2 - look.lead;
    for (const row of part.isThere[at] ? twin.rowsAt(part, at) : []) {
      yield* textsOf(twin, [page, board], row);
    }
    const hasLines = !holds && box.kind !== "field" && box.kind !== "picture";
    if (part.isThere[at] && words !== "" && hasLines && room >= LEAST) {
      const isSame = endsOf(page.linesOf(part, at).lines) === endsOf(board.linesOf(part, at));
      yield { words, isSame, by: Math.abs(page.wide(part, at) - board.wide(part, at)) };
    }
  }
}
const endsOf = (lines: readonly Pick<Line, "from" | "to">[]): string =>
  lines.map(({ from, to }) => `${from}-${to}`).join();
