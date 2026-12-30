// The code of each page. It comes when somebody goes there, or is about to. After a new version of the app its file is gone, and then
// the whole page has to be loaded, but only once a web server answers.
import type { Loose } from "#web/pages/visit";

/** A page, or how its code comes. */
export type Entry = Loose | (() => Promise<{ readonly default: Loose } | undefined>);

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
/**
 * One of the app's files hasn't come. That's what Chrome and Firefox say then, Safari, also when a host sends its HTML in the place of
 * the file, webpack with all its relatives, and Vite about a style sheet. Anything else is a mistake in the code of the page. Loading
 * that again doesn't help, and would never end.
 */
export const isMissing = (error: unknown): boolean =>
  /dynamically imported|^TypeError: Importing|JavaScript MIME type|^ChunkLoadError|Unable to preload/i.test(
    String(error),
  );

/** Somebody wants to go to an address. */
export interface Wish {
  readonly href: string;
  /** Whether it gets an entry of its own in the history, and not the one of the page that is there. */
  readonly isNew: boolean;
  /** Whether that's still so. */
  readonly isWanted: () => boolean;
  /** It takes long, or nobody waits any more. */
  readonly waits: (is: boolean) => void;
}
/** How long to wait before asking a web server again that isn't there, and for its answer. */
const [PAUSE, PATIENCE] = [2000, 8000];
/** Whoever waits longer than this for the next page wonders. */
const LATE = 1000;
const pause = (): Promise<void> =>
  new Promise((then) => {
    setTimeout(then, PAUSE);
  });
/**
 * Whether a web server says anything about this address. While it's away, whoever stands in front of it says a number from 500 on.
 * It can also send somebody elsewhere, to sign in there, and no script may see that.
 */
const answers = (href: string): Promise<boolean> =>
  fetch(href, {
    ...{ cache: "reload", redirect: "manual", signal: AbortSignal.timeout(PATIENCE) },
  }).then(
    ({ status }) => status < 500,
    () => false,
  );
/** Loads this address for real. */
export function loadNow({ href, isNew }: Pick<Wish, "href" | "isNew">): void {
  if (href === location.href) {
    location.reload();
  } else {
    location[isNew ? "assign" : "replace"](href);
  }
}
/**
 * Does that as soon as a web server answers, and for as long as somebody still wants it. With `isPatient`, it doesn't ask at once: when
 * nothing is there yet, that would go round and round.
 */
export async function load(wish: Wish, isPatient: boolean): Promise<void> {
  const { href, isWanted, waits } = wish;
  let isThere = !isPatient && (await answers(href));
  while (isWanted() && !isThere) {
    waits(true);
    await pause();
    isThere = isWanted() && (await answers(href));
  }
  if (isWanted()) {
    loadNow(wish);
  }
}
/**
 * Waits for the code of the page that somebody wants. When its file is gone, the address is loaded for real, and nothing comes back.
 * Nor does anything when they want to go elsewhere by then. A mistake in it is for whoever asks.
 */
export async function codeFor(
  wish: Wish,
  code: Promise<Loose>,
  isPatient: boolean,
): Promise<Loose | undefined> {
  const { isWanted, waits } = wish;
  const late = setTimeout(waits, LATE, true);
  try {
    return await code;
  } catch (error) {
    if (isWanted() && !isMissing(error)) {
      waits(false);
      throw error;
    }
    await (isWanted() && load(wish, isPatient));
    return undefined;
  } finally {
    clearTimeout(late);
  }
}
