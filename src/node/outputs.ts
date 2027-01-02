// What esbuild has made of an app, as a browser loads it: which files come together, and which only later.
import { resolve } from "node:path";
import { gzipSync } from "node:zlib";
import type { BuildResult } from "esbuild";
import { FILE, nameOf, type Values } from "#node/esbuild";

/** A file that esbuild has made. */
export interface Output {
  readonly contents: Uint8Array;
  /** What it begins with: a file of the app, or `MAIN`. */
  readonly begins: string | undefined;
  /** The addresses of what it loads at once, and of what it only loads later. */
  readonly now: readonly string[];
  readonly later: readonly string[];
}
/** All of them, each by its address. */
export type Outputs = ReadonlyMap<string, Output>;

/** `to` is the folder in which esbuild thinks that they are. */
export function outputsOf(
  { outputFiles, metafile }: BuildResult<{ write: false; metafile: true }>,
  folder: string,
  to: string,
): Outputs {
  const all = new Map(outputFiles.map(({ path, contents }) => [path, contents]));
  const addressOf = (path: string): string => path.slice(to.length);
  return new Map(
    Object.entries(metafile.outputs).map(([path, { entryPoint, imports }]) => {
      const asked = (kind: string): readonly string[] =>
        imports.flatMap((one) => (one.kind === kind && !one.external ? addressOf(one.path) : []));
      const contents = all.get(resolve(folder, path)) ?? new Uint8Array();
      const begins = entryPoint === undefined ? undefined : nameOf(entryPoint);
      const [now, later] = [asked("import-statement"), asked("dynamic-import")];
      return [addressOf(path), { contents, begins, now, later }];
    }),
  );
}
/** Where a browser finds what goes out as it is, such as a picture that the code imports, each by its own file. */
export const addressesIn = (
  { metafile }: Pick<BuildResult<{ metafile: true }>, "metafile">,
  to: string,
): Values =>
  Object.fromEntries(
    Object.entries(metafile.outputs).flatMap(([path, { inputs }]) =>
      FILE.test(path) ? Object.keys(inputs).map((file) => [file, path.slice(to.length)]) : [],
    ),
  );
/** The app's own files whose code only comes later. A package can have some as well, and what draws a page is one of ours. */
export const laterIn = (outputs: Outputs): readonly string[] => {
  const later = new Set([...outputs.values()].flatMap((one) => one.later));
  return [...later].flatMap((address) => {
    const file = outputs.get(address)?.begins ?? "";
    return /\.[cm]?[jt]sx?$/.test(file) && !/(?:^|\/)node_modules\//.test(file) ? [file] : [];
  });
};
/** These, and all that a browser loads together with them. */
export const withImports = (outputs: Outputs, firsts: readonly string[]): readonly string[] =>
  reachedFrom(firsts, (address) => outputs.get(address)?.now ?? []);
/**
 * What a page only loads later, when it begins with these. The code of another page isn't in there, because that comes when somebody goes to
 * it: `others` are the files in which these begin.
 */
export function laterThan(
  outputs: Outputs,
  firsts: readonly string[],
  others: readonly string[],
): readonly string[] {
  const all = reachedFrom(firsts, (address) => {
    const { now = [], later = [] } = outputs.get(address) ?? {};
    return [...now, ...later.filter((one) => !others.includes(one))];
  });
  return all.filter((address) => !firsts.includes(address));
}
function reachedFrom(
  firsts: readonly string[],
  next: (address: string) => readonly string[],
): readonly string[] {
  const all = new Set(firsts);
  // Whatever comes in on the way has its turn as well.
  for (const address of all) {
    next(address).forEach((one) => all.add(one));
  }
  return [...all];
}
/** In KB, as somebody downloads them. */
export const weigh = (outputs: Outputs, addresses: readonly string[]): number =>
  addresses
    .map((address) => gzipSync(outputs.get(address)?.contents ?? "", { level: 9 }).length / 1024)
    .reduce((sum, one) => sum + one, 0);
