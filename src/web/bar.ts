// How wide a scroll bar is in this browser.
import type { Twin } from "#web/twin";

type Page = Pick<Twin, "root" | "zoom">;
interface Known {
  /** For which zoom, and for which screen. A browser rounds it to whole pixels of that. */
  readonly by: string;
  readonly wide: number;
}
const known = new WeakMap<Page, Known>();
/** Not always a whole number, and `clientWidth` would round it. */
export function barOf(page: Page): number {
  const { root, zoom } = page;
  const by = `${zoom} ${devicePixelRatio}`;
  const before = known.get(page);
  if (before?.by === by) {
    return before.wide;
  }
  const [probe, inside] = [document.createElement("div"), document.createElement("div")];
  probe.style.cssText =
    "position:absolute;visibility:hidden;width:100px;height:9px;overflow:hidden auto;scrollbar-width:thin;scrollbar-gutter:stable";
  inside.style.height = "1px";
  probe.append(inside);
  root.append(probe);
  const { width } = inside.getBoundingClientRect();
  probe.remove();
  if (width === 0) {
    // Nobody lays out this page right now, so nobody knows.
    return 0;
  }
  const wide = 100 - width / zoom;
  known.set(page, { by, wide });
  return wide;
}
