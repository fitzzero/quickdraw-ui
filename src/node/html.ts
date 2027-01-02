// The HTML around the pages of an app. Most apps write none, and then it's made here. And what an HTML file asks for by the name of its
// source, it gets by the name that a build has given to that.
import { existsSync, readFileSync } from "node:fs";
import { join, posix } from "node:path";
import { hasPolicy, policyFor, refuseStopped, withoutRemarks } from "#node/again";
import { MAIN, Mistake } from "#node/esbuild";
import { type Found, MADE_IN, PUBLIC } from "#node/found";
import type { Ground } from "#web/pages/look";

/** What a browser looks for beside a page, when the app has it. */
const BESIDE = [
  ["favicon.svg", '<link rel="icon" href="/favicon.svg" />'],
  ["favicon.ico", '<link rel="icon" href="/favicon.ico" sizes="any" />'],
  ["apple-touch-icon.png", '<link rel="apple-touch-icon" href="/apple-touch-icon.png" />'],
  ["site.webmanifest", '<link rel="manifest" href="/site.webmanifest" />'],
] as const;
/** Otherwise a browser asks for one that isn't there, and says so in its console. */
const NO_ICON = '<link rel="icon" href="data:," />';

function inHead(folder: string, ground: Ground | undefined): readonly string[] {
  const beside = BESIDE.flatMap(([file, link]) =>
    existsSync(join(folder, PUBLIC, file)) ? [link] : [],
  );
  const themes = ["light", "dark"].map(
    (scheme, k) =>
      `<meta name="theme-color" media="(prefers-color-scheme: ${scheme})" content="${ground?.[k]}" />`,
  );
  return [
    '<meta charset="utf-8" />',
    '<meta name="viewport" content="width=device-width, initial-scale=1, interactive-widget=resizes-content" />',
    // Letters are as large as somebody has set them. Chrome on Android only tells a page that asks.
    '<meta name="text-scale" content="scale" />',
    '<meta name="color-scheme" content="light dark" />',
    ...(ground ? themes : []),
    "<title></title>",
    ...(beside.some((link) => link.includes('"icon"')) ? beside : [NO_ICON, ...beside]),
  ];
}
/** For an app without an HTML of its own. When nobody knows the color of its ground, it's that of the browser. */
export function usualHtml(folder: string, ground: Ground | undefined): string {
  const paper = ground ? `html { background: light-dark(${ground.join(", ")}); }\n      ` : "";
  return `<!doctype html>
<html lang="en">
  <head>
    ${inHead(folder, ground).join("\n    ")}
    <style>
      ${paper}body { margin: 0; }
      #app { position: fixed; inset: 0; }
    </style>
  </head>
  <body>
    <div id="app"></div>
  </body>
</html>
`;
}

/** An element that asks for something. A remark comes first, because nothing in there counts. */
const ASKS = /<!--[\s\S]*?-->|<(?:script|link)\b[^>]*>/gi;
const ADDRESS = /(?<=\s(?:src|href)\s*=\s*)(?:"[^"]*"|'[^']*')/i;
const isScript = (tag: string): boolean => /^<script/i.test(tag);
/** What a script or a style sheet asks for at this site. */
function askedBy(tag: string): string | undefined {
  const [address = ""] = ADDRESS.exec(tag) ?? [];
  const says = address.slice(1, -1).replace(/[?#].*/, "");
  const isBuilt = isScript(tag) ? /\.[cm]?[jt]sx?$/ : /^<link\b.*\.css\b/is;
  const isElsewhere = /^(?:[a-z][\w+.-]*:|\/\/)/i.test(says);
  return isElsewhere || !isBuilt.test(isScript(tag) ? says : tag) ? undefined : says;
}
/** The app's file that this element asks for. Nothing, when that's another site's, or goes out as it is. */
function sourceIn(tag: string, html: string, folder: string): string | undefined {
  const says = askedBy(tag);
  if (says === undefined) {
    return undefined;
  }
  const isThere = (file: string): boolean => existsSync(join(folder, file));
  const named = posix.join(says.startsWith("/") ? "." : posix.dirname(html), says);
  // An HTML file names what a browser gets, and that can be made of TypeScript.
  const file = [named, named.replace(/\.js$/, ".ts")].find(isThere);
  if (isScript(tag) && !/\stype\s*=\s*["']?module\b/i.test(tag)) {
    if (file === undefined || file.startsWith(`${PUBLIC}/`)) {
      return undefined;
    }
    throw new Mistake(`the script "${says}" needs type="module"`, html);
  }
  if (file === undefined && !isThere(`${PUBLIC}/${named}`)) {
    throw new Mistake(`nobody has "${says}"`, html);
  }
  return file;
}
/** All files of the app that this HTML asks for: scripts and style sheets. `file` is where it stands. */
export const sourcesIn = (html: string, file: string, folder: string): readonly string[] =>
  Array.from(html.matchAll(ASKS), ([tag]) => sourceIn(tag, file, folder)).filter(
    (source) => source !== undefined,
  );
/** The same HTML, with the address at which a browser finds each of them. */
export const withAddresses = (
  html: string,
  file: string,
  folder: string,
  addressOf: (source: string) => string | undefined,
): string =>
  html.replace(ASKS, (tag) => {
    const source = sourceIn(tag, file, folder);
    const address = source === undefined ? undefined : addressOf(source);
    return address === undefined ? tag : tag.replace(ADDRESS, () => `"${address}"`);
  });

/** Where this is in the HTML, but not in a remark. */
export const placeOf = (html: string, what: RegExp): number => withoutRemarks(html).search(what);
export const withAt = (html: string, more: string, at: number): string =>
  at < 0 ? html + more : html.slice(0, at) + more + html.slice(at);
/** Puts something into the head, before whatever is a script there. */
export const withFirst = (html: string, first: string): string =>
  withAt(html, first, placeOf(html, /<script\b|<\/head\b|<body\b|<div\b/i));
export const HEAD_ENDS = /<\/head\b|<body\b|<div\b/i;
/** The HTML with this in the browser's tab. A picture in the page can have a title as well, and that one stays. */
export function withTitle(html: string, title: string): string {
  const says = `<title>${title.replaceAll("&", "&amp;").replaceAll("<", "&lt;")}</title>`;
  const [at, end] = [placeOf(html, /<title\b/i), placeOf(html, HEAD_ENDS)];
  if (at < 0 || (end >= 0 && end < at)) {
    return withLast(html, `  ${says}\n  `);
  }
  return html.slice(0, at) + html.slice(at).replace(/<title\b[^>]*>[\s\S]*?<\/title>/i, () => says);
}
/** Puts something at the end of the head. */
export const withLast = (html: string, last: string): string =>
  withAt(html, last, placeOf(html, HEAD_ENDS));

/** Behind what says how to read this file, and in front of all that is loaded or runs. */
function firstPlace(html: string): number {
  const all = withoutRemarks(html);
  const [begin = ""] =
    /^\s*(?:<!doctype[^>]*>)?\s*(?:<html\b[^>]*>)?\s*(?:<head\b[^>]*>)?/i.exec(all) ?? [];
  // A browser only looks for this one among the first 1024 letters.
  const letters = /<meta\s[^>]*\bcharset\b[^>]*>/i.exec(all);
  const loads = all.search(/<(?:script|link|style|body|div)\b|content-security-policy/i);
  return letters && (loads < 0 || letters.index < loads)
    ? letters.index + letters[0].length
    : begin.trimEnd().length;
}
/**
 * The HTML with a policy in front of everything else, and behind that these lines, when a file can be missing that a build has made. One
 * that has a policy of its own keeps it, and then the lines come before that. And without any script, it stays to the letter. `more` are
 * the elements for its first picture.
 */
export function guarded(html: string, again = "", more: readonly string[] = []): string {
  const isMade = html.includes(`"/${MADE_IN}/`);
  if (!isMade && placeOf(html, /<script\b/i) < 0) {
    return html;
  }
  const at = firstPlace(html);
  const own = isMade && again !== "" ? [`<script>${again}</script>`] : [];
  const lines = [...own, ...more].map((line) => `\n    ${line}`).join("");
  const all = withAt(html, lines, at);
  const policy = `\n    <meta http-equiv="Content-Security-Policy" content="${policyFor(all)}" />`;
  return hasPolicy(html) ? all : withAt(all, policy, at);
}

/** An HTML as somebody has written it. A browser reads each end of a line as one letter, and counts it like that. */
const read = (folder: string, file: string): string =>
  readFileSync(join(folder, file), "utf8").replaceAll(/\r\n?/g, "\n");
/** What the HTML files of an app ask for. What its pages begin with isn't in there, because an HTML can also leave that to us. */
export function askedIn({ folder, app, main, html, documents }: Found): readonly string[] {
  const isOurs = html !== undefined && app !== undefined && main === undefined;
  if (isOurs && !/\sid\s*=\s*(?:"app"|'app'|app(?=[\s>/]))/i.test(read(folder, html))) {
    throw new Mistake('the pages need an element with id="app"', html);
  }
  const files = [...(html === undefined ? [] : [html]), ...documents.map(({ entry }) => entry)];
  const all = files.flatMap((file) => {
    const text = read(folder, file);
    refuseStopped(text, file);
    return sourcesIn(text, file, folder);
  });
  return [...new Set(all.filter((file) => app === undefined || file !== main))];
}
/** What one has to know for the HTML of an app. */
export interface Around {
  readonly found: Found;
  readonly ground: Ground | undefined;
  /** Where a browser finds what begins with this file. What runs first in the app is at `MAIN`. */
  readonly at: ReadonlyMap<string, string>;
}
/** An HTML file as a browser gets it. Without `of`, it's the one around the pages of the app. */
export function htmlOf(of: string, { found, ground, at }: Around): string {
  const { folder, html, main } = found;
  const file = of || html;
  const first = of === "" ? at.get(MAIN) : undefined;
  // An HTML of the app's own can name what runs first, and that's still for ours to begin.
  const addressOf = (source: string): string | undefined =>
    first !== undefined && source === main ? first : at.get(source);
  const text =
    file === undefined
      ? usualHtml(folder, ground)
      : withAddresses(read(folder, file), file, folder, addressOf);
  return first === undefined || text.includes(`"${first}"`)
    ? text
    : withLast(text, `  <script type="module" src="${first}"></script>\n  `);
}
