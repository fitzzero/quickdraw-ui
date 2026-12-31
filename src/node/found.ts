// What an app consists of. Nobody writes that down: its files stand where one looks for them first. docs/develop.md names these places,
// and each of them is a promise.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseEnv } from "node:util";
import { type Way, waysOf } from "#web/pages/address";

export interface Found {
  /** The app's folder. All other paths in here are from there. */
  readonly folder: string;
  /** The file with `export const app = pages(...)`. */
  readonly app: string | undefined;
  /** What runs first in the browser, when the app says that itself. */
  readonly main: string | undefined;
  /** The HTML around all pages, when the app has one of its own. */
  readonly html: string | undefined;
  /** The HTML files in `public`, each at its address: "/board/[id]" is public/board/[id].html. */
  readonly documents: readonly Way<string>[];
}
export type Environment = Readonly<Record<string, string | undefined>>;

/** Where all that is made lies. Its names say what is in a file, so a browser may keep each for good. */
export const MADE_IN = "assets";
/** What goes to a browser as it is. */
export const PUBLIC = "public";
/** Values that somebody has written down, for this folder only. */
export const VALUES = ".env";
const [APP, MAIN, HTML] = [
  ["src/app.ts", "app.ts", "src/app.js", "app.js"],
  ["src/main.ts", "main.ts", "src/main.js", "main.js"],
  ["index.html"],
];
/** Where one looks. So a file that only comes later counts from then on. */
export const PLACES: readonly string[] = [...APP, ...MAIN, ...HTML, VALUES];

/** "public/board/[id].html" is at "/board/[id]", and an index.html at its folder. */
const addressOf = (html: string): string =>
  `/${html.slice(PUBLIC.length + 1, -".html".length)}`.replace(/(^|\/)index$/, "") || "/";
function documentsIn(folder: string): Found["documents"] {
  const home = join(folder, PUBLIC);
  const files = existsSync(home) ? readdirSync(home, { recursive: true }) : [];
  const documents = files.flatMap((name) => {
    const path = `${PUBLIC}/${String(name).replaceAll("\\", "/")}`;
    return path.endsWith(".html") ? [[addressOf(path), path] as const] : [];
  });
  return waysOf(Object.fromEntries(documents.sort()));
}

export function findIn(folder: string): Found {
  const first = (names: readonly string[]): string | undefined =>
    names.find((name) => existsSync(join(folder, name)));
  if (existsSync(join(folder, PUBLIC, MADE_IN))) {
    throw new Error(
      `${PUBLIC}/${MADE_IN} needs another name. What we make stands at /${MADE_IN}, and a browser keeps all of that for good`,
    );
  }
  const [app, html] = [first(APP), first(HTML)];
  if (app === undefined && html === undefined) {
    throw new Error(
      `There is no app in ${folder}. It needs a src/app.ts with \`export const app = pages(...)\`, or an index.html`,
    );
  }
  return { folder, app, html, main: first(MAIN), documents: documentsIn(folder) };
}

/** The name of the app in its package.json, when it says one. Never its folder. */
export function appNameIn(folder: string): string | undefined {
  const file = join(folder, "package.json");
  if (!existsSync(file)) {
    return undefined;
  }
  try {
    const { name } = JSON.parse(readFileSync(file, "utf8")) as { readonly name?: unknown };
    return typeof name === "string" && name.trim() !== "" ? name.trim() : undefined;
  } catch {
    return undefined;
  }
}

/** All values: those that somebody has written down, and those that are set outside, which count more. */
export function environmentIn(folder: string, outside: Environment): Environment {
  const file = join(folder, VALUES);
  return { ...(existsSync(file) && parseEnv(readFileSync(file, "utf8"))), ...outside };
}
/**
 * What the code gets where it says `process.env.PUBLIC_…`. Everybody can read that in a page. So all other names are nothing there, and
 * never what they are here.
 */
export function valuesOf(
  environment: Environment,
  mode: "development" | "production",
): Readonly<Record<string, string>> {
  // Whoever comes from Next.js has the second kind of name, and so has quickdraw-core.
  const open = Object.entries(environment).filter(([name]) => /^(?:NEXT_)?PUBLIC_\w+$/.test(name));
  return {
    "process.env": "{}",
    "process.env.NODE_ENV": JSON.stringify(mode),
    ...Object.fromEntries(
      open.map(([name, value]) => [`process.env.${name}`, JSON.stringify(value)]),
    ),
  };
}
