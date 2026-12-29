// `/checks`: what watches a page in a browser while somebody develops it. All that it takes is in here, and the player only
// calls it. So an app that doesn't watch loads nothing of it.
import type { Box } from "#bones/tree";
import { type Checks, watcher } from "#engine/checks";
import type { WebWatcher } from "#web/watcher";

export type { Checks } from "#engine/checks";

const NO_HEIGHT =
  "one sees nothing of this page, because its element has no height. Give it one, such as `height: 100dvh`";
const SECOND =
  "the style sheets in this document are those of another page, and there's room for one. Put this page into a shadow root, or bring it with `page.show(next)`";

const OTHERS =
  "something else has changed words on this page, such as a translator. So from now on the browser draws it, or nobody would see them";

/** For which page the style sheets of a document are, by the first of them. */
const owners = new WeakMap<Element, Box | undefined>();
/** Whether a page has come into a document that has another one, or still has the style sheets of one that is gone. */
function isSecond(root: HTMLElement, page: Box | undefined): boolean {
  const home = root.getRootNode() as Document | ShadowRoot;
  const sheet = home.querySelector("style[data-qd]");
  const owner = sheet && owners.has(sheet) ? owners.get(sheet) : page;
  if (sheet) {
    owners.set(sheet, owner);
  }
  // Each page that runs has a canvas in front of its elements.
  return owner !== page || home.querySelectorAll(".qd>canvas").length > 1;
}

/** Says what is wrong with a page, for `play`. `say` gets one sentence at a time, such as `console.warn`. */
export function watch(say: (what: string) => void): Checks {
  const own = watcher(say);
  return {
    ...own,
    begin: (page, root) => {
      // One that isn't shown at all has no width either, and that's meant so.
      if (root.clientWidth > 0 && root.clientHeight === 0) {
        own.page(page, NO_HEIGHT);
      }
      if (isSecond(root, page.list.cells[0]?.box)) {
        own.page(page, SECOND);
      }
    },
    others: (page) => own.page(page, OTHERS),
    isThere: (src) => {
      const image = new Image();
      image.src = src;
      return image.decode().then(
        () => true,
        () => false,
      );
    },
  } as WebWatcher;
}
