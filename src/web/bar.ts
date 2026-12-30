// How wide a scroll bar is in this browser.
import type { Twin } from "#web/twin";

/** Not always a whole number, and `clientWidth` would round it. */
export function barOf(twin: Pick<Twin, "root" | "zoom">): number {
  const [probe, inside] = [document.createElement("div"), document.createElement("div")];
  probe.style.cssText =
    "position:absolute;visibility:hidden;width:100px;height:9px;overflow:hidden auto;scrollbar-width:thin;scrollbar-gutter:stable";
  inside.style.height = "1px";
  probe.append(inside);
  twin.root.append(probe);
  const { width } = inside.getBoundingClientRect();
  probe.remove();
  return 100 - width / twin.zoom;
}
