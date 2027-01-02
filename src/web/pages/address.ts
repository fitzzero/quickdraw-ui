// What an address of an app says. "/dish/[id]?week" has a path in which one part can be anything, and a word that can stand
// behind the `?`. No browser is asked here, so a build can use this as well.

export type Values = Readonly<Record<string, unknown>>;
/** An address of the table, and what stands there. */
export interface Way<Entry> {
  readonly path: string;
  /** What can stand behind the `?`. */
  readonly asks: readonly string[];
  readonly entry: Entry;
}

export const partsOf = (path: string): readonly string[] => path.split("/").filter(Boolean);
/** What a part of a path is called that can be anything. */
export const nameOf = (part: string): string | undefined => /^\[(.+)\]$/.exec(part)?.[1];
/** One can still read an address with these signs in it, and nobody takes them for something else there. */
const plain = (text: string): string => text.replace(/%(2C|3A|40)/g, decodeURIComponent);
const read = (part: string): string => {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
};

/** Two slashes at the beginning of a path lead to another site, once somebody makes a link of it. So this leaves only one. */
export const inSite = (path: string): string => path.replace(/^\/+/, "/");
export const withoutHash = (href: string): string => href.replace(/#.*/, "");

export function wayOf<Entry>(address: string, entry: Entry): Way<Entry> {
  const [path = "", asked = ""] = address.split("?");
  return { path, asks: asked.split("&").filter(Boolean), entry };
}
/** All of them. Where two fit, the one that says more comes first: "/dish/new" before "/dish/[id]". */
export const waysOf = <Entry>(table: Readonly<Record<string, Entry>>): readonly Way<Entry>[] => {
  // Behind every letter that there is, also those that only some languages have.
  const orderOf = ({ path }: Way<Entry>): string => path.replaceAll("[", "\uffff");
  return Object.entries(table)
    .map(([address, entry]) => wayOf(address, entry))
    .sort((one, other) => (orderOf(one) < orderOf(other) ? -1 : 1));
};

/** The words of an address: for each name in its path, and for each that can stand behind the `?`. Nothing, when this isn't its way. */
export function wordsIn(
  { path, asks }: Way<unknown>,
  { pathname, search }: Pick<URL, "pathname" | "search">,
): Values | undefined {
  const [own, parts, asked] = [partsOf(path), partsOf(pathname), new URLSearchParams(search)];
  const words = Object.fromEntries(asks.map((name) => [name, asked.get(name) ?? undefined]));
  const isIt = own.every((part, k) => {
    const [name, its] = [nameOf(part), read(parts[k] ?? "")];
    if (name) {
      words[name] = its;
    }
    return name || part === its;
  });
  return isIt && own.length === parts.length ? words : undefined;
}
/** An address can hold every word but half an emoji, as in a name that somebody has cut. */
const written = (word: unknown): string =>
  plain(encodeURIComponent(String(word).replace(/\p{Cs}/gu, "\ufffd")));
/** The path with these words in it. One of them can be empty, also the first one. */
export const pathWith = ({ path }: Way<unknown>, words: Values): string =>
  inSite(
    path
      .split("/")
      .map((part) => {
        const name = nameOf(part);
        return name ? written(words[name]) : part;
      })
      .join("/"),
  );
/** The names in an address where there can be anything: "id" in "/dish/[id]". */
export const openIn = (path: string): readonly string[] =>
  partsOf(path).flatMap((part) => nameOf(part) ?? []);
/** Whether a page still says such a name in the place of the word, also as an address has it. */
export const lacksWord = (html: string, path: string): boolean =>
  openIn(path).some((name) => {
    const says = `[${name}]`;
    return html.includes(says) || html.includes(encodeURIComponent(says));
  });
/** What the address is called in the HTML that stands at all those that no page has: the name of that file. */
const ELSEWHERE = "/404";
/**
 * What is true on a page that nobody has opened yet. In the place of each word of its address stands the name of that one: "[id]". A build
 * writes its HTML with that (ahead.ts), and in a browser the page begins with the same (turns.ts).
 */
export function nowAhead(way: Way<unknown>, shared: Values, wide = 0, isDark = false): Values {
  const words = Object.fromEntries([
    ...way.asks.map((name) => [name, undefined] as const),
    ...partsOf(way.path).flatMap((part) => {
      const name = nameOf(part);
      return name === undefined ? [] : [[name, part] as const];
    }),
  ]);
  const path = pathWith(way, words) || ELSEWHERE;
  return {
    ...shared,
    ...words,
    here: { path, from: undefined, wide, isDark, goingTo: undefined },
  };
}
/**
 * What stands behind the path, with the `?`. Whatever stands there and is none of its words stays. And when all of its words are
 * there already, nobody writes the same in another way.
 */
export function searchWith({ asks }: Way<unknown>, words: Values, search = ""): string {
  const asked = new URLSearchParams(search);
  if (asks.every((name) => (asked.get(name) ?? undefined) === words[name])) {
    return search;
  }
  for (const name of asks) {
    const word = words[name];
    if (word === undefined) {
      asked.delete(name);
    } else {
      asked.set(name, String(word));
    }
  }
  const all = plain(String(asked)).replace(/=(?=&|$)/g, "");
  return all && `?${all}`;
}
