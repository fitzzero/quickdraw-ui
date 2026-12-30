// An app that gets its data through quickdraw-core. There, a contract says what a server takes and what it gives, with schemas for all of
// that. No page needs those, and with zod they are larger than everything else in it. That package has a plugin for esbuild that leaves them
// out. Here it's found, so nobody has to say a word.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { Plugin } from "esbuild";

const CORE = "@fitzzero/quickdraw-core";
/** Where the app's own code is. */
const HOME = "src";
/** What stands behind `/bundler` of that package. */
interface Bundler {
  readonly forPages: {
    readonly esbuild: (about?: { readonly contracts: string }) => Plugin;
  };
}
interface Manifest {
  readonly exports?: Readonly<Record<string, string | { readonly import?: string }>>;
}
/** As the app's own version has it. Nothing, when the app has none, or one from before there was a plugin. */
async function bundlerIn(folder: string): Promise<Bundler | undefined> {
  let manifest: string;
  try {
    manifest = createRequire(join(folder, "package.json")).resolve(`${CORE}/package.json`);
  } catch {
    return undefined;
  }
  const { exports = {} } = JSON.parse(readFileSync(manifest, "utf8")) as Manifest;
  const door = exports["./bundler"];
  const file = typeof door === "object" ? door.import : door;
  return file === undefined
    ? undefined
    : ((await import(pathToFileURL(join(dirname(manifest), file)).href)) as Bundler);
}

const REMARKS = /\/\/.*|\/\*[\s\S]*?\*\//g;
const textOf = (path: string): string => readFileSync(path, "utf8").replaceAll(REMARKS, "");
const isFile = (path: string): boolean =>
  statSync(path, { throwIfNoEntry: false })?.isFile() === true;
/** Whatever a file takes from others beside it. A type is gone before anything runs. */
const TAKES = /^\s*(?:import|export)\s+(?!type\b)[^"';]*?\bfrom\s*["'](\.[^"']*)["']/gm;
function takenBy(file: string): readonly string[] {
  return Array.from(textOf(file).matchAll(TAKES), ([, from = ""]) => {
    const named = resolve(dirname(file), from);
    const inFolder = join(named, "index");
    // TypeScript lets somebody write the name that the file is going to have.
    const names = [named, named.replace(/\.([cm]?)js$/, ".$1ts")];
    return [...names, `${named}.ts`, `${named}.js`, `${inFolder}.ts`, `${inFolder}.js`].find(
      isFile,
    );
  }).filter((path) => path !== undefined);
}
/** All files in there that define a contract, and what these take from others, such as a schema that several of them share. */
export function contractsIn(home: string): ReadonlySet<string> {
  const all = existsSync(home) ? readdirSync(home, { recursive: true, encoding: "utf8" }) : [];
  const contracts = all
    .filter((path) => /\.[cm]?[jt]sx?$/.test(path) && !/(?:^|[\\/])node_modules[\\/]/.test(path))
    .map((path) => join(home, path))
    .filter((path) => isFile(path) && /\bdefineContract(?:\s*[(<]|\s+as\b)/.test(textOf(path)))
    .sort();
  const theirs = new Set(contracts);
  // Whatever comes in on the way has its turn as well.
  for (const file of theirs) {
    takenBy(file).forEach((one) => theirs.add(one));
  }
  return theirs;
}

/** What esbuild has to know about an app with quickdraw-core. */
export interface Core {
  /** For finished files. There, a page also gets only what it uses of the client. */
  readonly forPages: Plugin;
  /** While somebody develops, packages stay whole. But a page that asks a schema has to hear right then that it has none. */
  readonly forContracts: Plugin | undefined;
  /** The files that this is about. */
  readonly contracts: readonly string[];
}
export async function coreIn(folder: string): Promise<Core | undefined> {
  const { forPages } = (await bundlerIn(folder)) ?? {};
  if (forPages === undefined) {
    return undefined;
  }
  const home = join(folder, HOME);
  const theirs = contractsIn(home);
  if (theirs.size === 0) {
    // With a folder in which there is no contract, that plugin says that somebody has mistyped its name.
    return { forPages: forPages.esbuild(), forContracts: undefined, contracts: [] };
  }
  const { name, setup } = forPages.esbuild({ contracts: HOME });
  // It takes the schemas out of everything in that folder. But there are pages as well, and one of them can check a form with zod itself.
  const only = (more: Partial<Parameters<typeof setup>[0]>): Plugin => ({
    name,
    setup: (build) =>
      setup({
        ...build,
        onLoad: (options, load) =>
          build.onLoad(options, (asked) =>
            asked.path.startsWith(home) && !theirs.has(asked.path) ? undefined : load(asked),
          ),
        ...more,
      }),
  });
  return {
    forPages: only({}),
    forContracts: only({ onResolve: () => undefined }),
    contracts: [...theirs],
  };
}
