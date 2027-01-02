// Who has made the HTML of a page. A build writes it ahead, and a browser or a server can keep it for long. So the code that
// comes to it may be from another version, or have another drawing by then, and what stands there isn't its page any more.
import type { Filled } from "#draw/fill";

/** The version of this package. `bun run changes` writes it here with each release, as it does in package.json. */
export const VERSION = "0.7.0";

/** Where the element of a page says who has made it. */
export const MADE = "data-made";

/** A thing in a few letters. Another one hardly ever has the same. */
export function inShort(thing: unknown): string {
  const all = JSON.stringify(thing);
  let short = 0;
  for (let at = 0; at < all.length; at++) {
    short = Math.imul(short ^ all.charCodeAt(at), 0x01000193) >>> 0;
  }
  return short.toString(36);
}
/** The version, and the drawing in short. A page with the same has the same elements, words and sizes. */
export const madeBy = ({ drawing, screen }: Filled): string =>
  `${VERSION}-${inShort([screen, drawing])}`;
