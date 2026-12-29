// Somebody who has never heard of us takes the package, into an empty app outside of this repository. There the small app
// of the README gets built, two compilers read the types of every part, and plain Node loads them all.
import { execFile, execFileSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { gzipSync } from "node:zlib";
import { build, type BuildOptions } from "esbuild";
import type { Manifest } from "./make";
import { pack, type Packed } from "./pack";

export interface Tried {
  readonly packed: Packed;
  readonly parts: number;
  /** The app of the README, in KB. */
  readonly size: number;
}

/** Two bundles of the same code are never the same to the byte. In KB. */
const ROOM = 0.5;
/** As strict as an app can be, and it also reads our types themselves. */
const STRICT = {
  ...{ strict: true, exactOptionalPropertyTypes: true, skipLibCheck: false },
  ...{ noEmit: true, target: "es2022", types: [] },
};
/** The oldest TypeScript that the README names, and a new one. */
const [OLD, NEW] = ["tsc", "tsgo"].map((name) => resolve("node_modules/.bin", name)) as [
  string,
  string,
];
/** An app with a bundler as in the README, one without, and a server, which has no types of a browser. */
const APPS = [
  [OLD, "app.json", { module: "esnext", moduleResolution: "bundler" }, ["main.ts", "every.ts"]],
  [NEW, "node.json", { module: "nodenext" }, ["every.ts"]],
  [NEW, "server.json", { module: "nodenext", lib: ["es2022"] }, ["shared.ts"]],
] as const;

/** All of these parts, for a compiler and for a bundler. */
const every = (names: readonly string[]): string =>
  names.map((name, at) => `export * as part${at} from "${name}";`).join("\n");

/** An app that is as empty as one can be, with the package and with what gets tried. */
function moveIn(home: string, { filename }: Packed, name: string, parts: readonly string[]): void {
  const inside = join(home, "node_modules", name);
  mkdirSync(inside, { recursive: true });
  // For a package that needs no other and runs no script, npm does nothing else.
  execFileSync("tar", ["-xzf", join(home, filename), "-C", inside, "--strip-components=1"]);
  // Whoever compiles has a compiler, and `/code` names its types.
  symlinkSync(resolve("node_modules/typescript"), join(home, "node_modules/typescript"));
  const write = (path: string, text: string): void => writeFileSync(join(home, path), text);
  write("package.json", JSON.stringify({ name: "a-stranger", private: true, type: "module" }));
  ["drawing.ts", "main.ts"].forEach((path) => cpSync(`demo/dinner/${path}`, join(home, path)));
  write("every.ts", every(parts));
  write("shared.ts", every(parts.filter((part) => !part.startsWith(`${name}/web`))));
  write("load.js", parts.map((part) => `import "${part}";`).join("\n"));
  APPS.forEach(([, path, options, files]) =>
    write(path, JSON.stringify({ compilerOptions: { ...STRICT, ...options }, files })),
  );
}
/** Runs something in that app. When it ends badly, all that it has said is the reason. */
async function run(home: string, command: string, ...args: readonly string[]): Promise<void> {
  await promisify(execFile)(command, args, { cwd: home }).catch(
    ({ stdout, stderr }: { stdout: string; stderr: string }) => {
      const what = [command.replace(/^.*\//, ""), ...args].join(" ");
      throw new Error(`In an app from npm, this fails: ${what}\n${stdout}${stderr}`);
    },
  );
}
/** What an app downloads, in KB. */
async function sizeOf(app: BuildOptions): Promise<number> {
  const { outputFiles = [], warnings } = await build({
    ...{ bundle: true, minify: true, format: "esm", target: "es2022", write: false, ...app },
  });
  if (warnings.length > 0) {
    throw new Error(`esbuild warns: ${warnings.map(({ text }) => text).join("\n")}`);
  }
  return gzipSync(outputFiles[0]?.contents ?? "", { level: 9 }).byteLength / 1024;
}
/** An app from npm next to the same one from GitHub, which this repository builds out of src/. */
async function compare(what: string, npm: BuildOptions, github: BuildOptions): Promise<number> {
  const [size, before] = await Promise.all([sizeOf(npm), sizeOf(github)]);
  if (size > before + ROOM) {
    const sizes = `${size.toFixed(1)} KB, and ${before.toFixed(1)} KB from GitHub`;
    throw new Error(`From npm, ${what} is ${sizes}. Is something in there twice?`);
  }
  return size;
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
      stdin: { contents: every(parts), loader: "ts", resolveDir },
    });
    const small = (at: string): BuildOptions => ({ entryPoints: [join(at, "main.ts")] });
    const [size] = await Promise.all([
      compare("the README's app", small(home), small("demo/dinner")),
      compare("an app with every part", all(home), all(".")),
      run(home, "node", "load.js"),
      ...APPS.map(([compiler, path]) => run(home, compiler, "-p", path)),
    ]);
    return { packed, parts: parts.length, size };
  } finally {
    rmSync(home, { recursive: true });
  }
}
