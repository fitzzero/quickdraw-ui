// The code of each page. It comes when somebody goes there, or is about to. After a new version of the app its file is gone, and then
// the whole page has to be loaded, but only once a web server answers.
import { type Coming, keepAt, keptNow, newKept, triesNow } from "#web/pages/kept";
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
  readonly coming: Coming;
  /** Whether that's still so. */
  readonly isWanted: () => boolean;
  /** It takes long, or nobody waits any more. */
  readonly waits: (is: boolean) => void;
}
/** How long to wait before asking a web server again that isn't there, and for its answer. */
const [PAUSE, PATIENCE] = [2000, 8000];
/** So often the first page loads itself again when its code doesn't come. What is gone for good, somebody has to hear of. */
const ENOUGH = 5;
const pause = (time: number): Promise<void> =>
  new Promise((then) => {
    setTimeout(then, time);
  });
/** Asks for something past the browser's cache, up to its end, and gives back the number that the web server says. */
async function ask(href: string): Promise<number> {
  const answer = await fetch(href, {
    ...{ cache: "reload", redirect: "manual", signal: AbortSignal.timeout(PATIENCE) },
  });
  await answer.text();
  return answer.status;
}
/**
 * Whether a web server says anything about this address. While it's away, whoever stands in front of it says a number from 500 on, and
 * with 429, it wants to be asked later. It can also send somebody elsewhere, to sign in there, and no script may see that.
 */
const answers = (href: string): Promise<boolean> =>
  ask(href).then(
    (status) => status < 500 && status !== 429,
    () => false,
  );
/**
 * The browser can have kept the app's own scripts, and a name such as "/main.js" doesn't say of which version they are. An old one would
 * ask for the same files as before.
 */
const askForScripts = (): Promise<unknown> =>
  Promise.allSettled(
    Array.from(
      document.scripts,
      async ({ src }) => new URL(src).origin === location.origin && (await ask(src)),
    ),
  );
/** Loads this address for real. Whoever is there already gets the one where they are by now. */
export function loadNow({ href, coming }: Pick<Wish, "href" | "coming">): void {
  if (coming === "is there" || href === location.href) {
    location.reload();
  } else {
    location[coming === "goes" ? "assign" : "replace"](href);
  }
}
/**
 * Does that as soon as a web server answers, and for as long as somebody still wants it. The first page doesn't ask at once, and waits
 * twice as long each time: when what it needs is gone for good, that would go round and round.
 */
export async function load(wish: Wish, isFirst = false): Promise<undefined> {
  const { href, isWanted, waits } = wish;
  const tries = isFirst ? triesNow() : 0;
  let isThere = !isFirst && (await answers(href));
  while (isWanted() && !isThere) {
    waits(true);
    await pause(PAUSE * 2 ** tries);
    isThere = isWanted() && (await answers(href));
  }
  await (isWanted() && askForScripts());
  if (isWanted()) {
    if (isFirst) {
      keepAt(location.href, { ...(keptNow() ?? newKept()), tries: tries + 1 });
    }
    loadNow(wish);
    // Whoever is still here after that has said to their browser that they stay.
    await pause(PAUSE);
    waits(false);
  }
}
/**
 * Waits for the code of the page that somebody wants. When its file is gone, the address is loaded for real, and nothing comes back.
 * Nor does anything when they want to go elsewhere by then. A mistake in it is for whoever asks, and so is a first page whose file
 * never comes.
 */
export async function codeFor(
  wish: Wish,
  code: Promise<Loose | undefined>,
  isFirst: boolean,
): Promise<Loose | undefined> {
  try {
    return await code;
  } catch (error) {
    const helps = isMissing(error) && !(isFirst && triesNow() >= ENOUGH);
    if (wish.isWanted() && !helps) {
      throw error;
    }
    return wish.isWanted() ? load(wish, isFirst) : undefined;
  }
}
