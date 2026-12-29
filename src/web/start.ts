// The way into a page: a page of a drawing, or a screen with a state of its own, in an element of the app.
import type { Screen } from "#engine/screen";
import { begin } from "#web/begin";
import { Player } from "#web/play";
import type { Filled, PlayOptions, Playing } from "#web/playing";

export type { ShowOptions, PlayOptions, Playing } from "#web/playing";

/**
 * Shows a page in this element, which has to have a size. A `Screen` has a state of its own, and the
 * page follows it. If the page is in the element already, because a build wrote it, it stays, so it
 * has to say the same. There can be one page in each document or shadow root. In an app with style
 * sheets of its own, a shadow root also keeps those out.
 */
export function play<S extends object>(
  root: HTMLElement,
  page: Filled | Screen<S>,
  options: PlayOptions,
): Playing {
  const player = new Player(root, begin(page), options);
  return {
    show: (next, how = {}) => player.show(begin(next), how, "start" in next),
    place: () => player.place(),
    setPlain: (isPlain) => player.setPlain(isPlain),
    wear: (skin) => player.wear(skin),
    measure: () => player.measure(),
    close: () => player.close(),
  };
}
