// The folder that a build writes. Nobody finds anything of their own missing there.
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { NOT_FOUND } from "#node/answers";
import { PUBLIC } from "#node/found";
import { HEADERS } from "#node/lists";

/** Where finished files are, when nobody says otherwise. */
export const TO = "dist";
/** The first line of the list that a build writes. Somebody can have a list of that name themselves, but not with this in it. */
export const MARK = "# quickdraw-ui";
/** By one of these, one sees that a folder has an app in it. */
const PAGES = ["index.html", NOT_FOUND];
/** Some publish this folder from a branch of its own. All that they have ever published can be in there, and nowhere else yet. */
export const GIT = ".git";

const isIn = (folder: string, path: string): boolean => {
  const way = relative(folder, path);
  return way !== ".." && !way.startsWith(`..${sep}`) && !isAbsolute(way);
};
/** Whether a build has made what lies in there. */
function isOurs(home: string): boolean {
  const file = join(home, HEADERS);
  return existsSync(file) && readFileSync(file, "utf8").startsWith(MARK);
}
/**
 * Where that folder is, when a build may empty it. `dist` can hold somebody's compiled server, and any other name can be a slip. So there
 * has to be a list with our mark in it. In `dist`, a page is enough, because older versions have left no mark.
 */
export function placeFor(folder: string, to: string): string {
  const named = resolve(folder, to);
  const home = existsSync(named) ? realpathSync(named) : named;
  if (isIn(home, folder) || isIn(join(folder, PUBLIC), home)) {
    throw new Error(
      `The app itself lies in "${to}", and finished files need a folder for them alone: --to www`,
    );
  }
  const there = existsSync(home) ? readdirSync(home) : [];
  const hasPage = relative(folder, named) === TO && PAGES.some((name) => there.includes(name));
  if (there.length > 0 && !hasPage && !isOurs(home)) {
    throw new Error(
      `${to} has something in it that isn't from here, so it stays. Take it away first, or name another folder: --to www`,
    );
  }
  return home;
}
/** What the app says itself in one of the two lists. */
export function ownList(folder: string, name: string): string {
  const file = join(folder, PUBLIC, name);
  return existsSync(file) ? readFileSync(file, "utf8") : "";
}
/** Whether that goes out as it is. An HTML file is a page, and what stands in one of the lists comes together with ours. */
const isCopied = (file: string, lists: readonly string[]): boolean =>
  !file.endsWith(".html") && !lists.includes(file);
/** All files in `public` that go out as they are, by their paths in there. */
export function copiedFrom(folder: string, lists: readonly string[]): readonly string[] {
  const home = join(folder, PUBLIC);
  const all = existsSync(home) ? readdirSync(home, { recursive: true, encoding: "utf8" }) : [];
  return all
    .filter((path) => statSync(join(home, path)).isFile())
    .map((path) => path.replaceAll("\\", "/"))
    .filter((file) => isCopied(file, lists))
    .sort();
}
/** Empties the folder, and writes these files there, with what lies in `public`. */
export function put(
  to: string,
  files: ReadonlyMap<string, string | Uint8Array>,
  folder: string,
  lists: readonly string[],
): void {
  mkdirSync(to, { recursive: true });
  // The old pages and the mark only go when the new ones take their place. So whoever ends this in the middle can just begin again.
  const old = readdirSync(to).filter((name) => name !== GIT);
  const isKept = (name: string): boolean => name === HEADERS || PAGES.includes(name);
  const remove = (name: string): void => rmSync(join(to, name), { recursive: true });
  old.filter((name) => !isKept(name)).forEach(remove);
  for (const [file, contents] of files) {
    mkdirSync(dirname(join(to, file)), { recursive: true });
    writeFileSync(join(to, file), contents);
  }
  old.filter((name) => isKept(name) && !files.has(name)).forEach(remove);
  const home = join(folder, PUBLIC);
  if (existsSync(home)) {
    const filter = (path: string): boolean =>
      statSync(path).isDirectory() || isCopied(relative(home, path).replaceAll("\\", "/"), lists);
    cpSync(home, to, { recursive: true, dereference: true, filter });
  }
}
