// What watches a page in a browser, as the player knows it.
import type { Watcher } from "#engine/checks";
import type { Part } from "#engine/given";

export interface WebWatcher extends Watcher {
  /** The page has been in this element for a moment. */
  readonly begin: (page: Part, root: HTMLElement) => void;
  /** Something else has changed words on the page, and now the browser draws it. */
  readonly others: (page: Part) => void;
  /** Whether a picture comes to somebody who only wants to show it. */
  readonly isThere: (src: string) => Promise<boolean>;
}
