// What an app downloads for each part, minified and compressed: against its budget in size-limits.json, and
// against what it was where this branch left `dev`. In CI, the summary of the job has it as a table.
import { execFileSync } from "node:child_process";
import { appendFileSync, cpSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { BuildOptions, Plugin } from "esbuild";
import { type Size, weigh } from "./size/weigh";

type Sizes = ReadonlyMap<string, Size>;

/** What an app that only shows pages in the bones never loads: tools, looks with more than flat colors, and what code draws. */
const TOOLS = new Set([
  ...["./code", "./board", "./flesh", "./solid", "./marks", "./web/board", "./web/try"],
  ...["./lab", "./web/lab", "./web/pages", "./unstable", "./sketch", "./chart", "./scene"],
]);
/** Whatever a part only asks for later, with `import()`, counts for itself. */
const withoutLater: Plugin = {
  name: "without what comes later",
  setup: ({ onResolve }) =>
    onResolve({ filter: /./ }, ({ kind, path }) =>
      kind === "dynamic-import" ? { path, external: true } : undefined,
    ),
};
/** Only a server takes this part, so nobody downloads it. */
const SERVERS = "./node";
/** Each part of `draw` with a door of its own. `draw` has all of these already, and docs/speed.md says what a single word adds to a page. */
const WORDS = "./draw/";
const SMALL = "demo/dinner";
/** What a page of quickdraw-starter takes, with a look whose things one can press. */
const STARTER = `
export { box, button, column, drawing, each, field, fill, link, picture, row, same, screen, text, title, toggle } from "@fitzzero/quickdraw-ui/draw";
export { INKS, inDark, inLight, ink, inked, withoutNames } from "@fitzzero/quickdraw-ui/skin";
export { dress } from "@fitzzero/quickdraw-ui/solid";
export { play } from "@fitzzero/quickdraw-ui/web";`;

const read = (path: string): unknown => JSON.parse(readFileSync(path, "utf8"));
/**
 * All that this repository has in a folder, by the names under which an app imports it. And two whole apps, as a bundler splits them:
 * what comes before their page runs, and what comes after that.
 */
async function sizesIn(folder: string): Promise<Sizes> {
  const { exports } = read(join(folder, "package.json")) as { exports: Record<string, string> };
  const parts = Object.entries(exports).filter(
    ([name, file]) => file.endsWith(".ts") && name !== SERVERS && !name.startsWith(WORDS),
  );
  const core = parts.filter(([name]) => !TOOLS.has(name));
  const all = core.map(([, file], at) => `export * as e${at} from "${file}";`);
  const asEntry = (contents: string): BuildOptions => ({
    stdin: { contents, resolveDir: folder, loader: "ts" },
  });
  const partOf = async (code: string): Promise<Size> => {
    const { first } = await weigh({ ...asEntry(code), plugins: [withoutLater] });
    return first;
  };
  const codes = [
    ...parts.map(([name, file]) => [name.slice(2), `export * from "${file}";`] as const),
    ["all", all.join("\n")] as const,
  ];
  const apps: readonly (readonly [name: string, app: BuildOptions])[] = [
    ["small app", { entryPoints: [join(folder, SMALL, "main.ts")] }],
    ["starter's page", asEntry(STARTER)],
  ];
  const sizes = await Promise.all([
    ...codes.map(async ([name, code]) => [[name, await partOf(code)] as const]),
    ...apps.map(async ([name, app]) => {
      const { first, later } = await weigh(app);
      return [[name, first] as const, [`${name}, later`, later] as const];
    }),
  ]);
  return new Map(sizes.flat());
}
/** The same where this branch left `dev`. */
async function sizesBefore(): Promise<Sizes> {
  const folder = mkdtempSync(join(tmpdir(), "size-"));
  try {
    const base = execFileSync("git", ["merge-base", "HEAD", "origin/dev"], { encoding: "utf8" });
    const files = ["package.json", "src"];
    const input = execFileSync("git", ["archive", base.trim(), ...files], { maxBuffer: 2 ** 28 });
    execFileSync("tar", ["-x", "-C", folder], { input });
    // The same app on both sides, so that only what the package brings can be another size.
    cpSync(SMALL, join(folder, SMALL), { recursive: true });
    return await sizesIn(folder);
  } finally {
    rmSync(folder, { recursive: true });
  }
}

const kb = (size: number): string => `${size.toFixed(1)} KB`;
function moreThan(size: number, before: number | undefined): string {
  if (before === undefined) {
    return "new";
  }
  const more = kb(Math.abs(size - before));
  return more === kb(0) ? "same" : `${size > before ? "+" : "-"}${more}`;
}
/** What is wrong with a size, or nothing. */
function verdict(size: number, budget: number | undefined): string {
  if (budget === undefined) {
    return "NO BUDGET";
  }
  return size > budget ? "TOO BIG" : "";
}

const budgets = read("size-limits.json") as Record<string, number>;
const [now, before] = await Promise.all([
  sizesIn("."),
  // For example in a copy of the repository that doesn't have `dev`.
  sizesBefore().catch((why: unknown) => {
    console.log(`Nothing to compare with: ${String(why).split("\n")[0]}`);
    return undefined;
  }),
]);
const rows = [...now].map(([name, { minified, compressed }]) => ({
  ...{ name, minified: kb(minified), compressed: kb(compressed) },
  more: before ? moreThan(compressed, before.get(name)?.compressed) : "?",
  budget: `${budgets[name] ?? "?"} KB`,
  wrong: verdict(compressed, budgets[name]),
}));

const line = (...cells: readonly string[]): string =>
  cells.map((cell, at) => (at === 0 ? cell.padEnd(22) : cell.padStart(12))).join("");
console.log(line("part", "minified", "compressed", "since dev", "budget"));
for (const { name, minified, compressed, more, budget, wrong } of rows) {
  console.log(`${line(name, minified, compressed, more, budget)}  ${wrong}`.trimEnd());
}
if (rows.some(({ wrong }) => wrong !== "")) {
  console.error(
    "Make it smaller, or raise the budget in size-limits.json and say why in the pull request.",
  );
  process.exitCode = 1;
}

const summary = process.env["GITHUB_STEP_SUMMARY"];
if (summary) {
  const table = rows.map(({ name, compressed, more, budget, wrong }) => {
    const isOther = more !== "same" && more !== "?";
    const cells = [name, compressed, isOther ? `**${more}**` : more, `${budget} ${wrong}`.trim()];
    return `| ${cells.join(" | ")} |`;
  });
  const head = "| Part | Compressed | Since `dev` | Budget |\n| :--- | ---: | ---: | ---: |";
  appendFileSync(summary, `### What an app downloads\n\n${head}\n${table.join("\n")}\n`);
}
