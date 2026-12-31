// Where the view goes when it's about more than one's own hand: to the whole board, to one page, and to what one sees
// first.
import { statesOf, type Word } from "#board/labels";
import { cellAt, numberOf } from "#board/lay";
import { common, end, type Rect, spanOf } from "#board/rect";
import { clusterRows, type RowCluster } from "#board/rows";
import { avoidDie, lookAt, rectOnPane, type View } from "#board/view";
import { around } from "#bones/address";
import { rectOn, rectWithLooks, seenRect } from "#web/board/lying";
import { measureOf } from "#web/board/paint";
import type { Surface } from "#web/board/surface";
import { LINE, statesAmong, titlesOn } from "#web/board/titles";

/** With pages that are smaller than this in the window, one couldn't tell one from the other. */
const LEAST = 60;
/** A sentence that takes more of the window than this may go out of it. Everything would get tiny for it. */
const LONG = 0.6;
const DIE_GAP = 12;

/** The rows in which the pages lie, from above to below, each of them with the sentence that is its heading. */
export const rowsOn = ({ sheets, sentences }: Surface): readonly RowCluster[] =>
  clusterRows([
    ...sheets.all.map((sheet) => ({ ...rectOn(sheet), key: sheet.name })),
    ...sentences.all.map(({ id, says, rect }) => ({
      ...{ ...rect, key: `"${id}` },
      note: { id, says },
    })),
  ]);

/**
 * All of this in sight, with the sentences that have one of these numbers. From further away, a sentence is larger
 * on the board. So the view goes away until those fit as well.
 */
function viewOf(
  { pane, sentences }: Pick<Surface, "pane" | "sentences">,
  pages: readonly Rect[],
  ids: readonly string[],
): View | undefined {
  let view: View = { x: 0, y: 0, zoom: 1 };
  for (;;) {
    const { zoom } = view;
    const words = sentences.from(zoom).flatMap(({ id, rect }, k) => {
      const isLong = rect.wide * zoom > pane.wide * LONG;
      return ids.includes(id) ? ((isLong ? sentences.all[k]?.rect : rect) ?? []) : [];
    });
    const all = [...pages, ...words];
    if (all.length === 0) {
      return undefined;
    }
    const next = lookAt(pane, spanOf(all), zoom);
    if (next.zoom > zoom * 0.995) {
      return next;
    }
    view = next;
  }
}
/** Everything that lies on the board, but for the pages that aren't there yet. There is none on an empty one. */
export function wholeOf(
  surface: Surface,
  isThere: (sheet: Surface["sheets"]["all"][number]) => boolean = () => true,
): View | undefined {
  const { sheets, sentences, pane } = surface;
  const all = sheets.all.filter(isThere).map((sheet) => rectWithLooks(surface, sheet));
  const pages = all.map(({ x, y, wide, high }) => ({ x, y: y - 30, wide, high: high + 30 }));
  const ids = sentences.all.map(({ id }) => id);
  const die = surface.die();
  return avoidDie(
    pane,
    die,
    DIE_GAP,
    (part) => viewOf({ pane: part, sentences }, pages, ids),
    (view) =>
      !die ||
      ![...all, ...sentences.from(view.zoom).map(({ rect }) => rect)].some(
        (rect) => common(rectOnPane(view, pane, rect), die) > 0,
      ),
  );
}
/** Everything in sight with "", or one page or box of it. */
export function look(surface: Surface, at: string): void {
  const sheet = surface.sheetNamed(at.split(".")[0]);
  const whole = at === "" ? wholeOf(surface) : undefined;
  if (whole) {
    surface.goToSee(whole);
  } else if (sheet) {
    surface.visit(sheet);
  }
}
/**
 * Brings into sight what is on the board at first. That can come a bit later than the board itself. Says
 * whether it has come.
 */
export function lookFirst(surface: Surface): boolean {
  const view = surface.pane.wide < 2 ? undefined : wholeOf(surface);
  if (!view) {
    return false;
  }
  // Not when somebody has just drawn it. They see it already.
  if (!surface.copy.canUndo()) {
    surface.view = begins(surface, view) ?? view;
    surface.ears.wake();
  }
  return true;
}
/**
 * When everything is too small to find one's way, it begins with the first page and the heading of its row. Below
 * it one sees as much of the next rows as there is room for.
 */
function begins(surface: Surface, whole: View): View | undefined {
  const { sheets, pane } = surface;
  const all = sheets.all.map(rectOn);
  const [row] = rowsOn(surface);
  const [page] = row?.pages ?? [];
  if (!page || Math.max(...all.map(({ wide }) => wide)) * whole.zoom >= LEAST) {
    return undefined;
  }
  const ids = row?.head?.note ? [row.head.note.id] : [];
  const near = viewOf(surface, [page], ids);
  const room = (pane.high - pane.top - pane.bottom) / (near?.zoom ?? 1);
  const below = Math.max(...all.map((rect) => end(rect, 1))) - page.y;
  return viewOf(surface, [{ ...page, high: Math.max(page.high, Math.min(room, below)) }], ids);
}

/** Where a box is in the window, or the word for one of its states: "Home.List: empty". */
export function where(surface: Surface, at: string): Rect | undefined {
  const { view, pane } = surface;
  const rect = seenRect(surface, at);
  if (rect) {
    return rectOnPane(view, pane, rect);
  }
  const [, path = "", state] = /^(.*): (.*)$/.exec(at) ?? [];
  return statesSeen(surface, path).find(({ turn, words }) => turn && words === state)?.rect;
}
/** The words for the states of this box, and where one sees them in the window. */
function statesSeen(surface: Surface, path: string): readonly Word[] {
  const { sheets, looks, view, pane, angle } = surface;
  const k = sheets.all.findIndex(({ name }) => name === path.split(".")[0]);
  const { laid, at } = sheets.all[k] ?? {};
  const number = laid ? numberOf(laid.page, path) : -1;
  if (!laid || !at || number < 0) {
    return [];
  }
  // They are as large as from the front, also where all else is smaller because more has to fit in from the side.
  const { lettering, titles } = measureOf(looks, view.zoom / angle.share);
  if (number === 0) {
    // Those of a page stand beside its name.
    return statesAmong(titlesOn(surface, titles)[k] ?? []);
  }
  return statesOf(laid.part, cellAt(laid.page, number), lettering).map((word) => {
    const { rect } = word;
    return {
      ...word,
      rect: rectOnPane(view, pane, { ...rect, x: rect.x + at[0], y: rect.y + at[1] }),
    };
  });
}
/** Something right above a box that one can press, and the box that it stands on. On the board, that's none. */
export interface Line {
  readonly on: string;
  readonly rect: Rect;
}
/**
 * What one can press right above a box, from the inside out: the states of the boxes around it, and the line above its
 * page.
 */
export function linesAbove(surface: Surface, path: string): readonly Line[] {
  const on = around(path);
  if (on === "") {
    const page = where(surface, path);
    return page ? [{ on, rect: { ...page, y: page.y - LINE, high: LINE } }] : [];
  }
  const [first] = on.includes(".") ? statesSeen(surface, on) : [];
  return [...(first ? [{ on, rect: first.rect }] : []), ...linesAbove(surface, on)];
}
