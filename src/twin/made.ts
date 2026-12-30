// Who has made the HTML of a page. A build writes it ahead, and a browser or a server can keep it for long. So the code that
// comes to it may be from another version, or have another drawing by then, and what stands there isn't its page any more.
import type { Filled } from "#draw/fill";

/** The version of this package. `bun run changes` writes it here with each release, as it does in package.json. */
export const VERSION = "0.5.1";

/** Where the element of a page says who has made it. */
export const MADE = "data-made";

/** The version, and the drawing in short. A page with the same has the same elements, words and sizes. */
export function madeBy({ drawing, screen }: Filled): string {
  const all = JSON.stringify([screen, drawing]);
  let short = 0;
  for (let at = 0; at < all.length; at++) {
    short = Math.imul(short ^ all.charCodeAt(at), 0x01000193) >>> 0;
  }
  return `${VERSION}-${short.toString(36)}`;
}
