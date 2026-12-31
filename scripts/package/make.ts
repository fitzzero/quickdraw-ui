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
  /** Behind one of these names, the compiler can find another file than whoever runs it. */
  readonly imports: Readonly<Record<string, string | Paths>>;
  readonly exports: Paths;
}

/** What only this repository needs. Nothing that is a script may run in an app. */
const OURS = ["private", "files", "scripts", "devDependencies", "engines", "packageManager"];
/** These run in Node: the program behind `bin`, which nobody imports, and what an app's own server takes. */
const [PROGRAM, SERVER] = ["src/node/program.ts", "src/node/index.ts"];
/** Nobody imports these either. The program puts the first ones into a page, and asks an app with the last one. */
const PUT_IN = [
  ...["src/web/develop/changes.ts", "src/web/again.ts", "src/web/first.ts"],
  "src/web/pages/ahead.ts",
];
/** npm shows the README on its own page, and has no pictures there. */
const PICTURES = "https://raw.githubusercontent.com/fitzzero/quickdraw-ui/main/docs/pictures/";

const isSource = (path: string): boolean => path.endsWith(".ts");
/** What the compiler makes of a source: src/draw/index.ts, or src/*.ts for all of them. */
const built = (source: string, ending: ".js" | ".d.ts"): string =>
  source.replace(/^(\.\/)?src\/(.+)\.ts$/, `$1dist/$2${ending}`);
const mapped = <P>(
  paths: Readonly<Record<string, P>>,
  to: (path: P, name: string) => unknown,
): object =>
  Object.fromEntries(Object.entries(paths).map(([name, path]) => [name, to(path, name)]));

/** Our package.json, with what the compiler has made behind each name. */
const manifestFrom = (ours: Manifest): object => ({
  ...Object.fromEntries(Object.entries(ours).filter(([name]) => !OURS.includes(name))),
  imports: mapped(ours.imports, (path) =>
    typeof path === "string"
      ? built(path, ".js")
      : mapped(path, (file, who) => built(file, who === "types" ? ".d.ts" : ".js")),
  ),
  exports: mapped(ours.exports, (path) =>
    isSource(path) ? { types: built(path, ".d.ts"), default: built(path, ".js") } : path,
  ),
  publishConfig: { access: "public" },
});

/**
 * File by file, so an app's bundler finds the same modules as in src/, and nothing is in there twice. It begins at the
 * entries, and leaves out what only our tests need.
 */
function compile(folder: string, entries: readonly string[], more: object = {}): void {
  const settings = join(folder, "tsconfig.json");
  const options = { noEmit: false, declaration: true, declarationMap: true, types: [], ...more };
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
  // Behind some names in `imports`, the compiler doesn't find by itself what runs there.
  const others = Object.values(ours.imports).flatMap((paths) =>
    typeof paths === "string" ? [] : Object.values(paths),
  );
  const inPages = Object.values(ours.exports).filter((path) => join(path) !== SERVER);
  compile(folder, [...inPages, ...others, ...PUT_IN].filter(isSource));
  const inNode = { types: ["node"] };
  compile(folder, [PROGRAM], { ...inNode, declaration: false, declarationMap: false });
  compile(folder, [SERVER], inNode);
  // An editor leads from the types to these.
  const isNeeded = (path: string): boolean =>
    isSource(path) && existsSync(join(folder, built(path, ".d.ts")));
  files
    .filter((path) => path.startsWith("src/") && !isNeeded(path))
    .forEach((path) => rmSync(join(folder, path)));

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
