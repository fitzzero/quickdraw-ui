// `quickdraw-ui build`: finished files for any host, in dist/. What is in a file of `assets` stands in its name, so a browser may keep it
// for good. All of it is made in memory first. So when there's a mistake, what was there before stays.
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { gzipSync } from "node:zlib";
import type { BuildResult } from "esbuild";
import { about, type Given, lineOf, MAIN, nameOf, OPTIONS } from "#node/esbuild";
import { environmentIn, findIn, type Found, MADE_IN, PUBLIC, valuesOf } from "#node/found";
import { askedIn, htmlOf, withLast } from "#node/html";
import { saidIn } from "#node/ways";

const TO = "dist";
const HTML = "index.html";
/** Some publish this folder from a branch of its own. All that they have ever published can be in there, and nowhere else yet. */
const GIT = ".git";

/** Somebody's compiled server can lie there. So nobody empties a folder in which there is something, but no page. */
function refuseOthers(to: string): void {
  const there = existsSync(to) ? readdirSync(to) : [];
  if (there.length > 0 && !there.includes(HTML)) {
    throw new Error(
      `${TO}/ has something in it, but no ${HTML}. So that isn't from here, and it stays. Take it away first`,
    );
  }
}
/** Empties the folder, and writes these files there. */
function put(to: string, files: ReadonlyMap<string, string | Uint8Array>): void {
  mkdirSync(to, { recursive: true });
  // The old page only goes when the new one takes its place. So whoever ends this in the middle can just begin again.
  const old = readdirSync(to).filter((name) => name !== HTML && name !== GIT);
  old.forEach((name) => rmSync(join(to, name), { recursive: true }));
  for (const [file, contents] of files) {
    mkdirSync(dirname(join(to, file)), { recursive: true });
    writeFileSync(join(to, file), contents);
  }
}

/** A file that esbuild has made. */
interface Output {
  readonly contents: Uint8Array;
  /** What it begins with: a file of the app, or `MAIN`. */
  readonly begins: string | undefined;
  /** The addresses of what it loads at once, and of what it only loads later. */
  readonly now: readonly string[];
  readonly later: readonly string[];
}
/** All of them, each by its address. */
type Outputs = ReadonlyMap<string, Output>;

function outputsOf(
  { outputFiles, metafile }: BuildResult<{ write: false; metafile: true }>,
  folder: string,
): Outputs {
  const all = new Map(outputFiles.map(({ path, contents }) => [path, contents]));
  const addressOf = (path: string): string => path.slice(TO.length);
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
/** These, and all that a browser loads together with them. When `isAll`, also what it only loads later. */
function withImports(
  outputs: Outputs,
  firsts: readonly string[],
  isAll = false,
): readonly string[] {
  const all = new Set(firsts);
  // Whatever comes in on the way has its turn as well.
  for (const address of all) {
    const { now = [], later = [] } = outputs.get(address) ?? {};
    [...now, ...(isAll ? later : [])].forEach((next) => all.add(next));
  }
  return [...all];
}

const mainFor = ({ app }: Found): string => `import { app } from ${JSON.stringify(`./${app}`)};
app.play(document.getElementById("app"));`;

export interface Built {
  /** What a page needs, and what only comes after that, in KB as somebody downloads it. */
  readonly first: number;
  readonly later: number;
  /** What esbuild has doubts about, although it works. One line for each. */
  readonly doubts: readonly string[];
}
/** Makes finished files of the app in this folder. It throws when there's a mistake in it. */
export async function buildApp({ esbuild, folder, environment }: Given): Promise<Built> {
  const to = join(folder, TO);
  refuseOthers(to);
  const found = findIn(folder);
  const { app, html = "", main = MAIN, documents } = found;
  const define = valuesOf(environmentIn(folder, environment), "production");
  // When the app has a file that runs first, esbuild begins with that one. If one of ours only imported it, it could be gone: whoever
  // has `"sideEffects": false` in their package.json doesn't need a file from which nobody takes anything.
  const begins = [...(app === undefined ? [] : [main]), ...askedIn(found)];
  const names = `${MADE_IN}/[name]-[hash]`;
  const built = await esbuild.build({
    ...{ ...OPTIONS, define, minify: true, splitting: true, absWorkingDir: folder, outdir: TO },
    ...{ entryNames: names, chunkNames: names, plugins: [about(folder, mainFor(found))] },
    entryPoints: begins.map((file) => (file === MAIN ? { in: MAIN, out: "main" } : `./${file}`)),
  });
  const ground = app && (await saidIn(esbuild, folder, app, define)).ground;

  const outputs = outputsOf(built, folder);
  const at = new Map([...outputs].map(([address, one]) => [one.begins ?? "", address]));
  const first = app && at.get(main);
  if (first) {
    at.set(MAIN, first);
  }
  /** Each HTML names all scripts that its page begins with. So a browser asks for all of them at once. */
  const finished = (of: string): { readonly text: string; readonly needs: readonly string[] } => {
    const text = htmlOf(of, { found, ground: ground || undefined, at });
    const named = [...outputs.keys()].filter((address) => text.includes(`"${address}"`));
    const needs = withImports(outputs, named);
    const links = needs.flatMap((address) =>
      named.includes(address) ? [] : `  <link rel="modulepreload" href="${address}" />\n  `,
    );
    return { text: withLast(text, links.join("")), needs };
  };
  const { text, needs } = finished("");
  const files = new Map<string, string | Uint8Array>([[HTML, text]]);
  documents.forEach(({ entry }) => files.set(entry.slice(PUBLIC.length + 1), finished(entry).text));
  if (app !== undefined) {
    // Many hosts send this one for each address that they don't have, and the app knows what stands there.
    files.set("404.html", text);
  }
  outputs.forEach(({ contents }, address) => files.set(address.slice(1), contents));
  put(to, files);
  if (existsSync(join(folder, PUBLIC))) {
    const filter = (path: string): boolean =>
      !path.endsWith(".html") || statSync(path).isDirectory();
    cpSync(join(folder, PUBLIC), to, { recursive: true, dereference: true, filter });
  }
  const weigh = (addresses: readonly string[]): number =>
    addresses
      .map((address) => gzipSync(outputs.get(address)?.contents ?? "", { level: 9 }).length / 1024)
      .reduce((sum, one) => sum + one, 0);
  const later = withImports(outputs, needs, true).filter((address) => !needs.includes(address));
  const doubts = built.warnings.map((one) => lineOf(one, app ?? html));
  return { first: weigh(needs), later: weigh(later), doubts };
}
