// An app outside of this repository that is as empty as one can be, with the package from npm in it, and with what gets tried there.
import { execFile, execFileSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { filesOn } from "../examples";
import type { Packed } from "./pack";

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
const WITHOUT_PAGES = { module: "nodenext", lib: ["es2022"] };
/** The server on that page of the docs. */
const SENDS = "server.ts";
/** An app with a bundler as in the README, one without, a server that knows neither a browser nor Node, and one that sends a finished app. */
const APPS = [
  [OLD, "app.json", { module: "esnext", moduleResolution: "bundler" }, ["main.ts", "every.ts"]],
  [NEW, "node.json", { module: "nodenext" }, ["every.ts"]],
  [NEW, "shared.json", WITHOUT_PAGES, ["shared.ts"]],
  [OLD, "server.json", { ...WITHOUT_PAGES, types: ["node"] }, [SENDS]],
] as const;

/** All of these parts, for a compiler and for a bundler. */
export const every = (names: readonly string[]): string =>
  names.map((name, at) => `export * as part${at} from "${name}";`).join("\n");
/** Only an app's own server can run this one, so no page has it. */
export const isForPages = (part: string): boolean => !part.endsWith("/node");

/** Puts all of that into this folder. */
export function moveIn(
  home: string,
  { filename }: Packed,
  name: string,
  parts: readonly string[],
): void {
  const inside = join(home, "node_modules", name);
  mkdirSync(inside, { recursive: true });
  // For a package that needs no other and runs no script, npm does nothing else.
  execFileSync("tar", ["-xzf", join(home, filename), "-C", inside, "--strip-components=1"]);
  // Whoever compiles has a compiler, and `/code` names its types. Whoever has a server has the types of Node.
  mkdirSync(join(home, "node_modules/@types"));
  for (const one of ["typescript", "@types/node"]) {
    symlinkSync(resolve("node_modules", one), join(home, "node_modules", one));
  }
  const write = (path: string, text: string): void => writeFileSync(join(home, path), text);
  write("package.json", JSON.stringify({ name: "a-stranger", private: true, type: "module" }));
  ["drawing.ts", "main.ts"].forEach((path) => cpSync(`demo/dinner/${path}`, join(home, path)));
  const inPages = parts.filter(isForPages);
  write("every.ts", every(inPages));
  write("shared.ts", every(inPages.filter((part) => !part.startsWith(`${name}/web`))));
  write(SENDS, filesOn(readFileSync("docs/develop.md", "utf8"))[SENDS] ?? "");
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
/** Two compilers read the types of all parts, and plain Node loads them. */
export async function readAll(home: string): Promise<void> {
  await Promise.all([
    run(home, "node", "load.js"),
    ...APPS.map(([compiler, path]) => run(home, compiler, "-p", path)),
  ]);
}
