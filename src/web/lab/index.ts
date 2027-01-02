// The lab of an app: all of its parts and pages, each in all its looks. Others write a story for each of them. Here all of it
// comes out of the drawings that are there anyway.
import { bringThem } from "#web/kits";
import { LabPage } from "#web/lab/lab-page";
import type { LabOptions } from "#web/lab/options";

export type { LabOptions, LabSkin } from "#web/lab/options";
export interface OpenLab {
  /** Ends it, and leaves nothing in the element. */
  readonly close: () => void;
}
/**
 * Opens the lab in this element, which has to have a size. Whatever somebody looks at stands in the address, behind the #. So
 * a link leads to the very same, and the browser goes back and forward.
 */
export function openLab(element: HTMLElement, options: LabOptions): OpenLab {
  bringThem();
  const lab = new LabPage(element, options);
  return { close: () => lab.close() };
}
