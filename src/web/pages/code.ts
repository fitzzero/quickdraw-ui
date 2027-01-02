// The code of each page. It comes when somebody goes there, or is about to. After a new version of the app its file is gone, and then
// the whole page has to be loaded, but only once a web server answers.
import { inPatience, PATIENCE } from "#code-of";
import {
  type Coming,
  historyUrlOf,
  keepAt,
  keptNow,
  newKept,
  relativeOf,
  triesNow,
} from "#web/pages/kept";
import { isLeaving, stays } from "#web/pages/leaves";
import type { Loose } from "#web/pages/visit";

export { leaves } from "#web/pages/leaves";
// While somebody develops, that's another file: package.json says which one.
export { codeOf, type Entry } from "#code-of";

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
/** How long to wait before asking a web server again that isn't there. */
const PAUSE = 2000;
/** So often the first page loads itself again when its code doesn't come. What is gone for good, somebody has to hear of. */
const ENOUGH = 5;
const pause = (time: number): Promise<void> =>
  new Promise((then) => {
    setTimeout(then, time);
  });
/** Asks for something past the browser's cache, up to its end, and gives back the number that the web server says. */
async function ask(href: string): Promise<number> {
  const answer = await fetch(location.origin + relativeOf(href), {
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
 * The browser can have kept the app's own files, and a name such as "/main.js" doesn't say of which version one is. An old one would ask for
 * the same files as before. It can also have kept that a file isn't there, for as long as that one could be kept: during a deploy, the new
 * page can ask a server that only has the old version. So this asks for all scripts and style sheets that the page has loaded or wanted. Its
 * data isn't among them.
 */
function askForFiles(): Promise<unknown> {
  const { origin } = location;
  const all = [
    ...Array.from(document.scripts, ({ src }) => src),
    ...performance
      .getEntriesByType("resource")
      .flatMap((one) =>
        /^(?:script|link)$/.test((one as PerformanceResourceTiming).initiatorType)
          ? [one.name]
          : [],
      ),
  ].filter((href) => {
    try {
      const url = new URL(href, origin);
      return Boolean(href) && url.origin === origin && origin.startsWith(url.protocol);
    } catch {
      return false;
    }
  });
  return Promise.allSettled([...new Set(all)].map(ask));
}
/** Loads this address for real. Whoever is there already gets the one where they are by now. */
export function loadNow({ href, coming }: Pick<Wish, "href" | "coming">): void {
  const target = relativeOf(href);
  if (coming === "is there" || target === relativeOf(location.href)) {
    location.reload();
  } else {
    location[coming === "goes" ? "assign" : "replace"](historyUrlOf(target));
  }
}
/** Waits for as long as the browser itself is on its way to another page. */
async function untilNobodyLeaves({ isWanted }: Wish): Promise<void> {
  while (isWanted() && isLeaving()) {
    await pause(PAUSE);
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
    await untilNobodyLeaves(wish);
    isThere = isWanted() && (await answers(href));
  }
  await (isWanted() && askForFiles());
  await untilNobodyLeaves(wish);
  if (isWanted()) {
    if (isFirst) {
      keepAt(location.href, { ...(keptNow() ?? newKept()), tries: tries + 1 });
    }
    loadNow(wish);
    // Whoever is still here after that has said to their browser that they stay.
    await pause(PAUSE);
    stays();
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
    return await inPatience(code);
  } catch (error) {
    const helps = isMissing(error) && !(isFirst && triesNow() >= ENOUGH);
    if (wish.isWanted() && !helps) {
      throw error;
    }
    return wish.isWanted() ? load(wish, isFirst) : undefined;
  }
}
