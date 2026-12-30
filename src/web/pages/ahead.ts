// What each page of an app says before anybody has opened it. A build asks for that in Node (src/node/ways.ts), and writes it into an HTML of
// its own for each page. So it's there before any script. In a browser, a page begins with the same, and goes on from there.
import { nameOf, partsOf, pathWith, type Values, type Way } from "#web/pages/address";
import { codeOf, type Entry, type Told } from "#web/pages/code-of";
import { type Loose, saying, visitOf } from "#web/pages/visit";

/** What all addresses are called that no page has: the name of the file that stands there. */
const ELSEWHERE = "/404";
/** What is true on a page that nobody has opened yet. In the place of each word of its address stands the name of that one: "[id]". */
export function nowAhead(way: Way<unknown>, shared: Values, wide = 0): Values {
  const words = Object.fromEntries([
    ...way.asks.map((name) => [name, undefined] as const),
    ...partsOf(way.path).flatMap((part) => {
      const name = nameOf(part);
      return name === undefined ? [] : [[name, part] as const];
    }),
  ]);
  const here = { path: pathWith(way, words), from: undefined, wide, goingTo: undefined };
  return { ...shared, ...words, here };
}

/** One page of an app, as nobody has opened it yet. */
export interface Ahead {
  /** Its path in the table of the app. Nothing, for the one that stands at all other addresses. */
  readonly path: string | undefined;
  /** Where its code begins, when that comes later than the app's own. */
  readonly file: string | undefined;
  /** What stands in the browser's tab, or why only a browser can say that. */
  readonly tab: { readonly says: string } | { readonly wrong: unknown };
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
const NOBODY = { changed: (): void => undefined, step: (): void => undefined };

/**
 * All pages of an app. `files` are those whose code comes later. Nobody says which page is in which of them, so this looks where the one from
 * the table is.
 */
export function pagesAhead(
  { ways, options }: Told,
  files: Readonly<Record<string, () => Promise<object>>>,
): Promise<readonly Ahead[]> {
  const inFiles = Promise.all(
    Object.entries(files).map(async ([file, load]) => {
      const has = await inTime(load()).catch(() => ({}));
      return [file, new Set<unknown>(Object.values(has))] as const;
    }),
  );
  const tabOf = (way: Way<Entry>, page: Loose): string => {
    const shared = saying(() => options.start?.()) ?? {};
    const [seen] = visitOf(page, nowAhead(way, shared), NOBODY).look();
    return seen.tab();
  };
  const ahead = async (way: Way<Entry>, path?: string): Promise<Ahead> => {
    let file: string | undefined;
    try {
      const page = await inTime(codeOf(way.entry));
      file = (await inFiles).find(([, all]) => all.has(page))?.[0];
      return { path, file, tab: { says: tabOf(way, page) } };
    } catch (wrong) {
      return { path, file, tab: { wrong } };
    }
  };
  return Promise.all([
    ...ways.map((way) => ahead(way, way.path)),
    ahead({ path: ELSEWHERE, asks: [], entry: options.nowhere }),
  ]);
}
