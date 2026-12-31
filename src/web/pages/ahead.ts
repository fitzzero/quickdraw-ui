// What each page of an app says and shows before anybody has opened it. A build asks for that in Node (src/node/ways.ts), and writes it into an
// HTML of its own for each page. So it's there before any script. In a browser, a page begins with the same, and goes on from there. But
// nothing in a browser takes anything out of this file: it brings along all that writes a page as text.
import type { Filled } from "#draw/fill";
import { prepare } from "#engine/page";
import type { Skin } from "#skin/skin";
import { write } from "#twin/write";
import { type Scrollers, scrollersOf } from "#web/names";
import { lacksWord, nowAhead, openIn, type Way, wayOf } from "#web/pages/address";
import { codeOf, type Entry, type Told } from "#web/pages/code-of";
import { type Ground, groundOf, LOOK, lookOf } from "#web/pages/look";
import type { Options } from "#web/pages/turns";
import { type About, type Loose, NOBODY, saying, type Visit, visitOf } from "#web/pages/visit";

/** What one sees of a page in a window from so many pixels on. */
export interface WrittenWindow {
  readonly wide: number;
  /** Its style sheets, and the page itself. */
  readonly head: string;
  readonly body: string;
  readonly views: Scrollers;
}
/** What nobody can say about a page without a browser, and why. */
export interface Unknown {
  readonly what: "page" | "tab" | "about";
  readonly error: unknown;
}
/** What a page says and shows. Whatever isn't known is missing. */
interface Said {
  /** What stands in the browser's tab. */
  readonly title: string | undefined;
  readonly about: About | undefined;
  /** It has the look of this page, and that can be another one than the app's. */
  readonly ground: Ground | undefined;
  /** The narrowest one first. A wider one is only there when one sees something else in it. */
  readonly windows: readonly WrittenWindow[];
  readonly unknown: readonly Unknown[];
}
/** One page of an app, as nobody has opened it yet. */
export interface Ahead extends Said {
  /** Its path in the table of the app. Nothing, for the one that stands at all other addresses. */
  readonly path: string | undefined;
  /** Where its code begins, when that comes later than the app's own. */
  readonly file: string | undefined;
}
/** So long somebody may take to say something, in milliseconds. A build waits for all of them, so none can keep it. */
const PATIENCE = 3000;
const inTime = <T>(coming: T | Promise<T>): Promise<T> =>
  new Promise((then, fail) => {
    const timer = setTimeout(fail, PATIENCE, new Error("it waits for something that never comes"));
    Promise.resolve(coming)
      .then(then, fail)
      .finally(() => clearTimeout(timer));
  });

/** The letter in the place of a picture, where that is out of the name of a word: the "i" of "[id]". */
const LETTER = / data-letter="[^"]*"(?=[^<]* aria-label="\[|[^<]*><img\b[^<]* alt="\[)/g;
/**
 * A browser would ask for a picture right away, and nobody has one at such an address. Until the word is there, one sees the letter below it,
 * or nothing when nobody knows that either.
 */
const withoutLost = (body: string, path: string): string =>
  openIn(path).length === 0
    ? body
    : body
        .replaceAll(LETTER, "")
        .replaceAll(/<img\b[^<]* src="([^"]*)"[^<]*>/g, (image, src: string) =>
          lacksWord(src, path) ? "" : image,
        );

/** What a page says that it's about. It goes from here into an HTML, so it's nothing but words, numbers and lists of these. */
function aboutOf({ page: { about }, now }: Visit): About | undefined {
  const says = saying(() => (typeof about === "function" ? about(now()) : about));
  return typeof says === "string" ? { says } : says && JSON.parse(JSON.stringify(says));
}

/** Draws this page once for each window. `lost` is the page that stands at every address that nobody has. */
function said(way: Way<unknown>, page: Loose, options: Options, lost: Loose | undefined): Said {
  const unknown: Unknown[] = [];
  const ask = <T>(what: Unknown["what"], says: () => T): T | undefined => {
    try {
      return says();
    } catch (error) {
      unknown.push({ what, error });
      return undefined;
    }
  };
  const shared = ask("page", () => saying(() => options.start?.()) ?? {});
  const comeTo = (wide: number): Visit => visitOf(page, nowAhead(way, shared ?? {}, wide), NOBODY);
  const own = shared && ask("page", () => comeTo(0));
  const [seen, filled] = (own && ask("page", own.look)) ?? [];
  if (!own || !seen || !filled) {
    return { title: undefined, about: undefined, ground: undefined, windows: [], unknown };
  }
  /** Nobody has a dish that is called "[id]". That says nothing about the one that somebody asks for. */
  const isLost = seen.page === lost && openIn(way.path).length > 0;

  const skinOf = ({ page: { skin = options.skin }, now }: Visit): Skin =>
    typeof skin === "function" ? saying(() => skin({ ...shared, here: now()["here"] })) : skin;
  const first = ask("page", () => skinOf(isLost ? own : seen));
  const windowIn = (wide: number, what: Filled, skin: Skin): WrittenWindow => {
    const [{ drawing, screen }, { head, body }] = [what, write(what, skin)];
    const views = scrollersOf(drawing, prepare(drawing, screen, skin));
    const sheets = head.replace("<style", (style) => `${style} ${LOOK}="${lookOf(skin)}"`);
    return { wide, head: sheets, body: withoutLost(body, way.path), views };
  };
  const drawn = (skin: Skin): readonly WrittenWindow[] => {
    const all: WrittenWindow[] = [windowIn(0, filled, skin)];
    const widths = (options.widths ?? []).filter((wide) => wide > 0);
    for (const wide of widths.sort((one, other) => one - other)) {
      const [its, what] = comeTo(wide).look();
      const [next, before] = [windowIn(wide, what, skinOf(its)), all.at(-1)];
      if (next.head !== before?.head || next.body !== before.body) {
        all.push(next);
      }
    }
    return all;
  };
  return {
    title: isLost ? undefined : ask("tab", seen.tab),
    // A page that stands in the place of this one can leave that to it.
    about: ask("about", () => (isLost ? undefined : aboutOf(seen)) ?? aboutOf(own)),
    ground: first && groundOf(first),
    windows: (!isLost && first && ask("page", () => drawn(first))) || [],
    unknown,
  };
}

/**
 * All pages of an app. `files` are those whose code comes later. Nobody says which page is in which of them, so this looks where the one from
 * the table is.
 */
export async function pagesAhead(
  { ways, options }: Told,
  files: Readonly<Record<string, () => Promise<object>>>,
): Promise<readonly Ahead[]> {
  const all: readonly Way<Entry>[] = [...ways, wayOf("", options.nowhere)];
  // First the code of all of them. To draw a page takes a while, and nobody else may run out of time for that.
  const [codes, inFiles] = await Promise.all([
    Promise.allSettled(all.map(({ entry }) => inTime(codeOf(entry)))),
    Promise.all(
      Object.entries(files).map(async ([file, load]) => {
        const has = await inTime(load()).catch(() => ({}));
        return [file, new Set<unknown>(Object.values(has))] as const;
      }),
    ),
  ]);
  const pageAt = (k: number): Loose | undefined => {
    const code = codes.at(k);
    return code?.status === "fulfilled" ? code.value : undefined;
  };
  return all.map((way, k) => {
    const [page, code, path] = [pageAt(k), codes[k], way.path || undefined];
    if (!page) {
      const error: unknown = code?.status === "rejected" ? code.reason : undefined;
      const nothing = { title: undefined, about: undefined, ground: undefined, windows: [] };
      return { path, file: undefined, ...nothing, unknown: [{ what: "page", error }] };
    }
    const file = inFiles.find(([, has]) => has.has(page))?.[0];
    return { path, file, ...said(way, page, options, pageAt(-1)) };
  });
}
