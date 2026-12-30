// Two lists beside the files of a finished app say what a host does with them: `_redirects` which address has which page, and `_headers`
// what a browser may do with each file. They are in the words that Cloudflare and Netlify read, and our own server reads the same two
// (answers.ts). So one place says it, and an app adds its own lines in files of the same names in `public`.
import { MADE_IN, PUBLIC } from "#node/found";
import { hasWord, type Reader, readerOf, SITE } from "#node/reader";
import { nameOf, partsOf, waysOf } from "#web/pages/address";

/** A host reads them, and never sends one. */
export const [HEADERS, REDIRECTS] = ["_headers", "_redirects"] as const;

/** Where the page of an address stands, so that any host finds it. What can be anything is called `any` there: dish/any.html. */
export function fileFor(path: string): string {
  const parts = partsOf(path).map((part) => (nameOf(part) ? "any" : part));
  return `${parts.join("/") || "index"}.html`;
}
/** The one address at which a host has this file. With its ending, Cloudflare leads the browser there first. */
export const withoutEnding = (file: string): string =>
  file.replace(/(?:(?:^|\/)index)?\.html$/, "") || "/";
const linesOf = (list: string): readonly string[] =>
  list
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "" && !line.startsWith("#"));
const together = (lines: readonly string[]): string => lines.map((line) => `${line}\n`).join("");

// --- which address has which page

export interface Redirect {
  readonly from: string;
  readonly to: string;
  /** With 200, somebody gets the file at `to` where they are. With all others, they are led there. */
  readonly status: number;
}
const KNOWN = new Set([200, 301, 302, 303, 307, 308]);
/** Another site. Cloudflare leads nobody to one without https. And an address of ours never says which site that is. */
export const isElsewhere = (to: string): boolean =>
  /^https:\/\/[^\s/:?#*]+(?::\d+)?(?:[/?#]|$)/.test(to) && URL.canParse(to);
const isHere = (path: string): boolean => /^\/(?!\/)/.test(path);

/** Nothing, when neither Cloudflare nor our own server can do what this line says. */
function redirectOf(line: string): Redirect | undefined {
  const [from = "", to = "", status = "302", ...more] = line.replace(/\s+#.*$/, "").split(/\s+/);
  const own = { from, to, status: Number(status) };
  const canLead = isHere(to) || (isElsewhere(to) && own.status !== 200);
  return isHere(from) && canLead && KNOWN.has(own.status) && more.length === 0 ? own : undefined;
}
const lineOf = ({ from, to, status }: Redirect): string => `${from} ${to} ${status}`;
/** What the app says itself. Cloudflare goes round in circles for `/about /about.html 200`, so its ending goes. */
function ownLine(line: string): string {
  const own = redirectOf(line);
  return own?.status === 200 ? lineOf({ ...own, to: withoutEnding(own.to) }) : line;
}
/** A path as a browser asks for it, and as Cloudflare writes it: "/ink@2x.png" is "/ink%402x.png" there, and it leads everybody to that one. */
const asked = (path: string): string =>
  new URL(SITE + path.replaceAll(/[%?#]/g, encodeURIComponent)).pathname;
const written = (path: string): string => `/${partsOf(path).map(encodeURIComponent).join("/")}`;
/** One line for all addresses that this one can be, such as `/dish/:a /dish/any 200`. */
function lineFor(way: string): Redirect {
  let count = 0;
  const nextName = (): string => `:${(10 + count++).toString(36)}`;
  const from = partsOf(way).map((part) => (nameOf(part) ? nextName() : part));
  const to = written(withoutEnding(fileFor(way)));
  return { from: asked(`/${from.join("/")}`), to, status: 200 };
}
/**
 * Which address has which page, where the name of its file doesn't say it. `paths` are those of all pages, and `others` the addresses of all
 * files that are no page.
 */
export function redirectsFor(
  paths: readonly string[],
  others: readonly string[] = [],
  own = "",
): string {
  // The one that says more comes first.
  const ways = waysOf(Object.fromEntries(paths.map((path) => [path, path])));
  const isOpen = (path: string): boolean => partsOf(path).some((part) => nameOf(part));
  const open = ways.flatMap(({ path }) => (isOpen(path) ? [lineFor(path)] : []));
  const readers = open.map(({ from }) => readerOf(from));
  const isTaken = (path: string): boolean => readers.some((read) => read(path) !== undefined);
  // A line counts before a file. So whatever has a name of its own at such an address gets a line as well, and that one comes first.
  const named = [...ways.flatMap(({ path }) => (isOpen(path) ? [] : [path])), ...others];
  const fixed = named
    .map((path) => ({ from: asked(path), to: written(path), status: 200 }))
    .filter(({ from }) => isTaken(from));
  const all = { from: `/${MADE_IN}/*`, to: `/${MADE_IN}/:splat`, status: 200 };
  const made = isTaken(`/${MADE_IN}/any`) ? [all] : [];
  // The first line that fits is the one that counts, and that's for the app to say.
  return together([...linesOf(own).map(ownLine), ...[...fixed, ...made, ...open].map(lineOf)]);
}

/** Cloudflare reads so many lines with a word in them. From the first of these on, all others count as well. */
const MOST = 100;
/** Lines that count for nothing, and why: nobody can do what some of them say, and Cloudflare leaves out others without a word. */
export function unreadIn(redirects: string): readonly string[] {
  const lines = linesOf(redirects).map((line) => [line, redirectOf(line)] as const);
  const wrong = lines.flatMap(([line, says]) => (says ? [] : [line]));
  const all = lines.flatMap(([, says]) => says ?? []);
  const first = all.findIndex(({ from }) => hasWord(from));
  const tooMany = first < 0 ? [] : all.slice(first + MOST);
  const [next] = tooMany;
  return [
    // All others are ours, and those are right.
    ...wrong.map((line) => `${PUBLIC}/${REDIRECTS}: no host can do what this says: ${line}`),
    ...(next
      ? [
          `${REDIRECTS}: Cloudflare reads ${MOST} lines from the first one on that has a ":" or a "*", and leaves out the last ${tooMany.length}. That begins with "${lineOf(next)}"`,
        ]
      : []),
  ];
}

// --- what a browser may do with a file

/** What the build says about all of them, and about those that have their content in their name. */
const OURS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  "/*": {
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Content-Security-Policy": "frame-ancestors 'self'",
  },
  [`/${MADE_IN}/*`]: { "Cache-Control": "public, max-age=31536000, immutable" },
};
/** What a list says about some addresses. Each name is there as somebody has written it, and it counts without its capitals. */
interface Block {
  /** `! Name` takes away what another block has said. */
  readonly unset: ReadonlyMap<string, string>;
  readonly set: ReadonlyMap<string, readonly [name: string, value: string]>;
}
/** All of them, by their addresses. When somebody has written two for the same one, they mean both. */
function blocksIn(list: string): ReadonlyMap<string, Block> {
  const blocks = new Map<
    string,
    { unset: Map<string, string>; set: Map<string, [string, string]> }
  >();
  let last = "";
  for (const line of linesOf(list)) {
    if (/^(?:\/|[^\s:]+:\/\/)/.test(line)) {
      last = line;
      blocks.set(line, blocks.get(line) ?? { unset: new Map(), set: new Map() });
      continue;
    }
    const { unset, set } = blocks.get(last) ?? {};
    const [, name = "", value = ""] = /^([^\s:]+)\s*:\s*(.+)$/.exec(line) ?? [];
    if (line.startsWith("!")) {
      const own = line.slice(1).trim();
      unset?.set(own.toLowerCase(), own);
    } else if (name !== "") {
      const [, before] = set?.get(name.toLowerCase()) ?? [];
      set?.set(name.toLowerCase(), [name, before ? `${before}, ${value}` : value]);
    }
  }
  return blocks;
}
/** What the app says about the addresses of one of ours takes the place of that. */
function mixed(ours: Readonly<Record<string, string>>, theirs: Block | undefined): Block {
  const { unset = new Map<string, string>(), set = new Map() } = theirs ?? {};
  const own = new Map(
    Object.entries(ours).map(([name, value]) => [name.toLowerCase(), [name, value] as const]),
  );
  const kept = [...own].filter(([name]) => !unset.has(name) && !set.has(name));
  return {
    unset: new Map([...unset].filter(([name]) => !own.has(name))),
    set: new Map([...kept, ...set]),
  };
}
/**
 * What a browser may do with each file. When the app has a block for the same addresses as we do, both are one here. In two of them,
 * Cloudflare would take nothing away, and say both values of a name.
 */
export function headersFor(own = ""): string {
  const theirs = blocksIn(own);
  const ours = Object.entries(OURS).map(
    ([address, says]) => [address, mixed(says, theirs.get(address))] as const,
  );
  const lines = [...new Map([...ours, ...theirs, ...ours])].flatMap(([address, block]) => {
    const all = [
      ...Array.from(block.unset.values(), (name) => `  ! ${name}`),
      ...Array.from(block.set.values(), ([name, value]) => `  ${name}: ${value}`),
    ];
    return all.length > 0 ? [address, ...all] : [];
  });
  return together(lines);
}

// --- both of them, for whoever answers

export interface Lists {
  readonly headers: readonly (Block & { readonly read: Reader })[];
  readonly redirects: readonly (Redirect & { readonly read: Reader })[];
}
export function listsIn(headers: string, redirects: string): Lists {
  // Cloudflare goes through these by their addresses, and not by their lines. One that names a site is only for Cloudflare.
  const blocks = [...blocksIn(headers)]
    .filter(([address]) => isHere(address))
    .sort(([one], [other]) => (one < other ? -1 : 1));
  return {
    headers: blocks.map(([address, block]) => ({ ...block, read: readerOf(address) })),
    redirects: linesOf(redirects).flatMap((line) => {
      const redirect = redirectOf(line);
      return redirect ? [{ ...redirect, read: readerOf(redirect.from) }] : [];
    }),
  };
}
