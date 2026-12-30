// What somebody gets who asks for an address of a finished app: which file, and what their browser may do with it. The two lists beside the
// files say that (lists.ts), so it's the same as on a host that reads them. This knows neither a disk nor a server.
import { MADE_IN } from "#node/found";
import { HEADERS, isElsewhere, type Lists, REDIRECTS, withoutEnding } from "#node/lists";
import { filled, SITE, type Words } from "#node/reader";
import { partsOf } from "#web/pages/address";

/** What stands at every address that nobody has. A host for plain files knows this name as well. */
export const NOT_FOUND = "404.html";
/** Nobody gets one of these by its name. */
const HIDDEN = new Set([HEADERS, REDIRECTS, NOT_FOUND].map((name) => `/${name}`));

export interface Site extends Lists {
  /** Whether there's a file with this name, such as "/dish/any.html". */
  readonly has: (file: string) => boolean;
}
export interface Asked {
  readonly method: string;
  /** The path, with what stands behind the `?`. */
  readonly url: string;
  /** Somebody wants to see something. When code asks for a file that isn't there, a page in its place would be a script that doesn't run. */
  readonly isPage: boolean;
}
export interface Answer {
  readonly status: number;
  /** Their names have no capitals. */
  readonly headers: Readonly<Record<string, string>>;
  /** The file to send. Without one, the status says it all. */
  readonly file: string | undefined;
  /** Whether the app has something at this address. Where it doesn't, another server can still have it. */
  readonly isThere: boolean;
}

const KEEPS = "cache-control";
/** A new version can come at any moment. So a browser asks each time whether it still has the right one. */
const ASKS_AGAIN = { [KEEPS]: "public, max-age=0, must-revalidate" };
/** That something isn't there or has gone elsewhere, nobody may keep. During a deploy, a new page can ask a server with the old version. */
const KEEPS_NOTHING = { [KEEPS]: "no-store" };

/** All that the lists say about an answer, on top of what is usual for one. */
function headersAt(
  { headers }: Lists,
  path: string,
  status: number,
  usual: Answer["headers"],
): Answer["headers"] {
  const all = new Map(Object.entries(usual));
  /** The first list takes the place of what is usual, and each further one adds to that. */
  const said = new Set<string>();
  // A list knows only addresses, and not whether there's a file.
  const counts = (name: string): boolean => name !== KEEPS || status === 200;
  for (const { read, unset, set } of headers) {
    const words = read(path);
    if (words === undefined) {
      continue;
    }
    [...unset.keys()].filter(counts).forEach((name) => all.delete(name));
    for (const [name, [, value]] of set) {
      if (counts(name)) {
        const before = said.has(name) ? all.get(name) : undefined;
        const own = filled(value, words);
        all.set(name, before === undefined ? own : `${before}, ${own}`);
        said.add(name);
      }
    }
  }
  return Object.fromEntries(all);
}

/** Where a line leads. Two slashes at the beginning would be another site, and nobody may write one into an address of this one. */
function targetOf(to: string, words: Words): URL {
  const all = filled(to, words);
  const inSite = (): string => all.replace(/^[^?#]*/, (path) => path.replaceAll(/[/\\]+/g, "/"));
  return new URL(isElsewhere(to) ? all : SITE + inSite());
}
function lineAt(
  path: string,
  { redirects }: Lists,
): { readonly target: URL; readonly status: number } | undefined {
  for (const { read, to, status } of redirects) {
    const words = read(path);
    if (words) {
      return { target: targetOf(to, words), status };
    }
  }
  return undefined;
}

/** The name that somebody asks for. Nothing, when a part of it has a slash in it: that one lies between no two folders. */
function decoded(path: string): string | undefined {
  try {
    return /%2f/i.test(path) ? undefined : decodeURIComponent(path);
  } catch {
    // Half of a sign, such as "%E4%".
    return undefined;
  }
}
/** Each page has one address: never with two slashes, none at its end, and without the name of its file. */
function ownAddress(path: string, { has }: Site): string {
  const own = `/${partsOf(path).join("/")}`;
  const file = own.replace(/\/index$/, "/index.html");
  return file.endsWith(".html") && has(decoded(file) ?? "") ? withoutEnding(file) : own;
}
function fileAt(path: string, { has }: Site): string | undefined {
  const name = decoded(path)?.replace(/^\/$/, "");
  const names = name === undefined ? [] : [name, `${name}.html`, `${name}/index.html`];
  return names.find((one) => has(one) && !HIDDEN.has(one));
}

/** An answer about the question itself, and not about an address. */
const refused = (status: number, more: Answer["headers"] = {}): Answer => ({
  ...{ status, headers: { ...KEEPS_NOTHING, ...more }, file: undefined, isThere: false },
});
export function answerTo(asked: Asked, site: Site): Answer {
  const { method, url, isPage } = asked;
  if (!url.startsWith("/")) {
    // No browser asks like that.
    return refused(400);
  }
  if (method !== "GET" && method !== "HEAD") {
    return refused(405, { allow: "GET, HEAD" });
  }
  const { pathname, search } = new URL(SITE + url);
  const says = (status: number, usual: Answer["headers"], file?: string): Answer => ({
    ...{ status, headers: headersAt(site, pathname, status, usual), file },
    isThere: status < 400,
  });
  const leads = (status: number, location: string): Answer =>
    says(status, { ...KEEPS_NOTHING, location });
  const line = lineAt(pathname, site);
  if (line && line.status !== 200) {
    line.target.search ||= search;
    return leads(line.status, line.target.href.replace(SITE, ""));
  }
  const own = ownAddress(line?.target.pathname ?? pathname, site);
  if (!line && own !== pathname) {
    return { ...leads(308, own + search), isThere: answerTo({ ...asked, url: own }, site).isThere };
  }
  const file = fileAt(own, site);
  if (file !== undefined) {
    return says(200, ASKS_AGAIN, file);
  }
  const isSeen = isPage && !own.startsWith(`/${MADE_IN}/`) && site.has(`/${NOT_FOUND}`);
  return says(404, KEEPS_NOTHING, isSeen ? `/${NOT_FOUND}` : undefined);
}
