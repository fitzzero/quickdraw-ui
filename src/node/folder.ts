// The folder that a build writes. Nobody finds anything of their own missing there.
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative } from "node:path";
import { NOT_FOUND } from "#node/answers";
import { PUBLIC } from "#node/found";

/** By one of these, one sees that a folder has an app in it. */
const PAGES = ["index.html", NOT_FOUND];
/** Some publish this folder from a branch of its own. All that they have ever published can be in there, and nowhere else yet. */
export const GIT = ".git";

/** Somebody's compiled server can lie there. So nobody empties a folder in which there is something, but no page. */
export function refuseOthers(to: string, name: string): void {
  const there = existsSync(to) ? readdirSync(to) : [];
  if (there.length > 0 && !PAGES.some((page) => there.includes(page))) {
    throw new Error(
      `${name}/ has something in it, but no index.html. So that isn't from here, and it stays. Take it away first`,
    );
  }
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
  // The old pages only go when the new ones take their place. So whoever ends this in the middle can just begin again.
  const old = readdirSync(to).filter((name) => name !== GIT);
  const remove = (name: string): void => rmSync(join(to, name), { recursive: true });
  old.filter((name) => !PAGES.includes(name)).forEach(remove);
  for (const [file, contents] of files) {
    mkdirSync(dirname(join(to, file)), { recursive: true });
    writeFileSync(join(to, file), contents);
  }
  old.filter((name) => PAGES.includes(name) && !files.has(name)).forEach(remove);
  const home = join(folder, PUBLIC);
  if (existsSync(home)) {
    const filter = (path: string): boolean =>
      statSync(path).isDirectory() || isCopied(relative(home, path).replaceAll("\\", "/"), lists);
    cpSync(home, to, { recursive: true, dereference: true, filter });
  }
}
