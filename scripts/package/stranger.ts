// Somebody who has never heard of us takes the package, into an empty app outside of this repository. There the small app
// of the README gets built, two compilers read the types of every part, and plain Node loads them all.
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { BuildOptions } from "esbuild";
import { weigh, type Weight } from "../size/weigh";
import { every, isForPages, moveIn, readAll } from "./empty";
import type { Manifest } from "./make";
import { pack, type Packed } from "./pack";
import { tryProgram } from "./program";

export interface Tried {
  readonly packed: Packed;
  readonly parts: number;
  /** The app of the README. */
  readonly app: Weight;
}

/** Two bundles of the same code are never the same to the byte. In KB. */
const ROOM = 0.5;
/** An app from npm next to the same one from GitHub, which this repository builds out of src/. Neither half may be larger. */
async function compare(what: string, npm: BuildOptions, github: BuildOptions): Promise<Weight> {
  const [app, before] = await Promise.all([weigh(npm), weigh(github)]);
  for (const when of ["first", "later"] as const) {
    const [size, other] = [app[when].compressed, before[when].compressed];
    if (size > other + ROOM) {
      const sizes = `${size.toFixed(1)} KB, and ${other.toFixed(1)} KB from GitHub`;
      throw new Error(
        `From npm, what ${what} loads ${when} is ${sizes}. Is something in there twice?`,
      );
    }
  }
  return app;
}

/** Takes the package that lies in this folder. It throws when something doesn't work. */
export async function tryPackage(folder: string): Promise<Tried> {
  const { name, exports } = JSON.parse(readFileSync("package.json", "utf8")) as Manifest;
  const parts = Object.keys(exports)
    .filter((path) => path !== "./package.json")
    .map((path) => name + path.slice(1));
  const home = mkdtempSync(join(tmpdir(), "a-stranger-"));
  try {
    const packed = pack(resolve(folder), "--pack-destination", home);
    moveIn(home, packed, name, parts);
    const all = (resolveDir: string): BuildOptions => ({
      stdin: { contents: every(parts.filter(isForPages)), loader: "ts", resolveDir },
    });
    // A page that only fills its drawing at first, and draws with words later.
    const filled = (resolveDir: string): BuildOptions => ({
      stdin: {
        contents: `
          export { each, fill } from "${name}/draw/fill";
          export const later = () => import("./drawing");`,
        ...{ loader: "ts", resolveDir },
      },
    });
    const small = (at: string): BuildOptions => ({ entryPoints: [join(at, "main.ts")] });
    const [app] = await Promise.all([
      compare("the README's app", small(home), small("demo/dinner")),
      compare("an app with every part", all(home), all(".")),
      compare("a page that only fills its drawing", filled(home), filled("demo/dinner")),
      readAll(home),
      tryProgram(home, name),
    ]);
    return { packed, parts: parts.length, app };
  } finally {
    rmSync(home, { recursive: true });
  }
}
