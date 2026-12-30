// The elements around what code draws: a frame over its box, a table for whoever can't see it, and what somebody can use behind a
// page.
import type { Cell } from "#engine/page";
import type { OwnSketch } from "#engine/sketch";
import { type Attributes, tableHtml, written } from "#twin/html";
import { HIGH } from "#twin/shown";

export { clean, isApart } from "#twin/html";

/**
 * What code draws stands in a frame over all of its box. Behind a page means above its ground, and below all of its boxes.
 * With an order of its own, the frame would be a picture for itself, and light in there would add to nothing. So it only says
 * by this name how deep all of that lies. `when` says that it's only for the day, or for the night.
 */
export const DEEP = "--qd-deep";
export const frameOf = (isBehind: boolean, high = 0, when = ""): Attributes => ({
  class: `qd-sketch${when}`,
  style: `position:absolute;inset:0;border-radius:inherit;overflow:hidden;pointer-events:none${isBehind ? `;${DEEP}:-1` : high > 0 ? `;${HIGH}:${Math.round(high)}px` : ""}`,
});
/** How high that is, when the box itself is as high as this. */
export const highOf = ({ size, look }: Cell, high: number): number =>
  size[1] < 0 ? high - 2 * look.padY : 0;
export const frameHtml = (inside: string, ...how: Parameters<typeof frameOf>): string =>
  `<div${written(frameOf(...how))}>${inside}</div>`;
/** What somebody can use behind a page has an element there as well: for the keys, and with its words for a screen reader. */
export const groupOf = (says: string): Attributes => ({
  ...{ class: "qd-behind", role: "group", "aria-label": says, tabindex: "0", "data-used": "" },
  style: "position:absolute;inset:0;pointer-events:none",
});
export const groupHtml = ({ says, table, ...sketch }: OwnSketch): string =>
  sketch.isUsed ? `<div${written(groupOf(says))}>${tableHtml(table?.())}</div>` : "";
