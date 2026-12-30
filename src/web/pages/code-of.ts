// The code of a page: nobody asks for it twice. While somebody develops, develops.ts stands in the place of this file and keeps a page
// that is open, whatever becomes of its code. Which of the two it is, package.json says with the name `#code-of`. For the compiler and
// in every finished app, it's this one.
import type { Way } from "#web/pages/address";
import type { Options } from "#web/pages/turns";
import type { Loose } from "#web/pages/visit";

/** A page, or how its code comes. */
export type Entry = Loose | (() => Promise<{ readonly default: Loose } | undefined>);

/** What an app has said about its pages. */
export interface Told {
  readonly ways: readonly Way<Entry>[];
  readonly options: Options;
}
/** Only our own program asks for that. So here it goes nowhere, and a bundler leaves out the whole call. */
export function tell(_app: object, _told: Told): void {}

const codes = new WeakMap<Entry, Loose | Promise<Loose>>();
/** The page itself, once its code is there. Nobody asks for one twice, unless it hasn't come. */
export function codeOf(entry: Entry): Loose | Promise<Loose> {
  if (typeof entry !== "function") {
    return entry;
  }
  const known = codes.get(entry);
  if (known) {
    return known;
  }
  const coming = entry().then((file) => {
    if (!file) {
      // Vite can keep it to itself that a file is gone.
      throw new TypeError("Importing a page gave nothing");
    }
    if (!file.default) {
      throw new Error("The file of a page has no `export default`");
    }
    codes.set(entry, file.default);
    return file.default;
  });
  codes.set(entry, coming);
  coming.catch(() => codes.delete(entry));
  return coming;
}
