// The package for npm: JavaScript and types for each file of src/, with the sources, the pages and a package.json of its own
// beside them. An app that takes the package from GitHub gets none of this, and compiles src/ itself.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pack } from "./pack";

type Paths = Readonly<Record<string, string>>;
export interface Manifest {
  readonly name: string;
  readonly version: string;
  readonly imports: Paths;
  readonly exports: Paths;
}

/** What only this repository needs. Nothing that is a script may run in an app. */
const OURS = ["private", "files", "scripts", "devDependencies", "engines", "packageManager"];
/** npm shows the README on its own page, and has no pictures there. */
const PICTURES = "https://raw.githubusercontent.com/fitzzero/quickdraw-ui/main/docs/pictures/";

const isSource = (path: string): boolean => path.endsWith(".ts");
/** What the compiler makes of a source: src/draw/index.ts, or src/*.ts for all of them. */
const built = (source: string, ending: ".js" | ".d.ts"): string =>
  source.replace(/^(\.\/)?src\/(.+)\.ts$/, `$1dist/$2${ending}`);
const mapped = (paths: Paths, to: (path: string) => unknown): object =>
  Object.fromEntries(Object.entries(paths).map(([name, path]) => [name, to(path)]));

/** Our package.json, with what the compiler has made behind each name. */
const manifestFrom = (ours: Manifest): object => ({
  ...Object.fromEntries(Object.entries(ours).filter(([name]) => !OURS.includes(name))),
  imports: mapped(ours.imports, (path) => built(path, ".js")),
  exports: mapped(ours.exports, (path) =>
    isSource(path) ? { types: built(path, ".d.ts"), default: built(path, ".js") } : path,
  ),
  publishConfig: { access: "public" },
});

/**
 * File by file, so an app's bundler finds the same modules as in src/, and nothing is in there twice. It begins at the
 * entries, and leaves out what only our tests need.
 */
function compile(folder: string, entries: readonly string[]): void {
  const settings = join(folder, "tsconfig.json");
  const options = { noEmit: false, declaration: true, declarationMap: true, types: [] };
  writeFileSync(
    settings,
    JSON.stringify({
      extends: resolve("tsconfig.json"),
      compilerOptions: { ...options, rootDir: "src", outDir: "dist" },
      ...{ files: entries, include: [] },
    }),
  );
  execFileSync("node_modules/.bin/tsgo", ["-p", settings], { stdio: "inherit" });
  rmSync(settings);
}

/** Empties the folder, and puts the package there. */
export function makePackage(folder: string): Manifest {
  const ours = JSON.parse(readFileSync("package.json", "utf8")) as Manifest;
  rmSync(folder, { recursive: true, force: true });
  // First all that an app gets from GitHub.
  const files = pack(".", "--dry-run").files.map(({ path }) => path);
  files.forEach((path) => cpSync(path, join(folder, path)));
  compile(folder, Object.values(ours.exports).filter(isSource));
  const isNeeded = (path: string): boolean =>
    isSource(path) && existsSync(join(folder, built(path, ".js")));
  files
    .filter((path) => path.startsWith("src/") && !isNeeded(path))
    .forEach((path) => rmSync(join(folder, path)));

  // README.md says how one gets the package from GitHub, and docs/releasing.md has what it says once it's on npm.
  const how = [`--directory=${folder}`, `--include=${folder}/README.md`];
  execFileSync("git", ["apply", ...how, "docs/releasing.md"], { stdio: "inherit" });
  const readme = readFileSync(join(folder, "README.md"), "utf8");
  writeFileSync(
    join(folder, "README.md"),
    readme.replaceAll('"docs/pictures/', () => `"${PICTURES}`),
  );
  writeFileSync(
    join(folder, "package.json"),
    `${JSON.stringify(manifestFrom(ours), undefined, 2)}\n`,
  );
  return ours;
}
