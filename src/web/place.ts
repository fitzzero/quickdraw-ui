// Where somebody is on a page: how far each box is scrolled, and which one has the focus. It's plain data, so an app keeps
// it with the address, and a page can begin there again. Browsers do that for pages of their own.
//
// A list comes back to the row that one saw at its upper edge, and not to a number of pixels. So it's also right when
// others have come above it meanwhile.
import type { Tree } from "#bones/tree";
import { focusedIn, outwards } from "#web/focus";
import { type Name, nameOf } from "#web/names";
import { scrollersIn } from "#web/scroller";
import type { Twin } from "#web/twin";

/** `playing.place()` says it, and `show(page, { at })` goes there. It fits into `history.state` and into JSON. */
export interface PagePlace {
  /** What has the focus. */
  readonly focus?: Name;
  /** Whatever is scrolled. All others are where they open: at their beginning, or at their end. */
  readonly views: readonly {
    readonly box: Name;
    /** So many pixels one is away from where it opens. For one that opens at its end, that's below zero. */
    readonly by: number;
    /**
     * What one sees at its beginning, and how far from there each of that begins. The first one can be cut off there, and
     * then that's below zero. The next ones count when it's gone, and last those that come before it.
     */
    readonly sees: readonly (readonly [box: Name, from: number])[];
  }[];
  /** Where they are in what lies behind the page, such as from where they look at a scene. That only says it itself. */
  readonly behind?: unknown;
}
export type View = PagePlace["views"][number];
const round = (size: number): number => Math.round(size * 100) / 100;

/** Where somebody is on this page right now. */
export function placeOn(twin: Twin, tree: Tree): PagePlace {
  const { root } = twin;
  const named = (element: Element | null): Name | undefined => {
    // What scrolls, and some fields, stand one step inside of their box. What a scene tells is further in.
    for (const one of outwards(element, root)) {
      const spot = twin.boxAt(one);
      if (spot) {
        return nameOf(twin, tree, spot);
      }
    }
    return undefined;
  };
  const focused = focusedIn(root);
  const focus = root.contains(focused) ? named(focused) : undefined;
  const views = scrollersIn(twin).flatMap((scroller): readonly View[] => {
    const box = named(scroller.view);
    if (!box || !scroller.isAway || scroller.isNearEnd()) {
      return [];
    }
    const sees = scroller.seen().flatMap(([thing, from]) => {
      const name = named(thing);
      return name ? [[name, round(from)] as const] : [];
    });
    return [{ box, by: round(scroller.by), sees }];
  });
  const behind = twin.faces?.sketched?.own.place();
  return { ...(focus && { focus }), views, ...(behind !== undefined && { behind }) };
}

type Loose<T> = { readonly [key in keyof T]?: unknown };
const loose = <T>(value: unknown): Loose<T> => (value ?? {}) as Loose<T>;
const listOf = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : []);
const isName = (value: unknown): value is Name =>
  Array.isArray(value) &&
  typeof value[0] === "string" &&
  value.every((one) => typeof one === "string" || typeof one === "number");
const isThing = (value: unknown): value is View["sees"][number] =>
  Array.isArray(value) && isName(value[0]) && Number.isFinite(value[1]);
/**
 * Only what can be a place. An older version of the app may have kept it, or somebody has made it up. What it says about
 * boxes that aren't there does no harm.
 */
export function soundPlace(place: unknown): PagePlace {
  const { focus, views, behind } = loose<PagePlace>(place);
  return {
    ...(isName(focus) && { focus }),
    ...(behind !== undefined && { behind }),
    views: listOf(views).flatMap((view): readonly View[] => {
      const { box, by, sees } = loose<View>(view);
      return isName(box) && typeof by === "number" && Number.isFinite(by) && by !== 0
        ? [{ box, by, sees: listOf(sees).filter(isThing) }]
        : [];
    }),
  };
}
