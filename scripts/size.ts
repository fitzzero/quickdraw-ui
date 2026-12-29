// What an app downloads for each part, minified and compressed: against its budget in size-limits.json, and
// against what it was where this branch left `dev`. In CI, the summary of the job has it as a table.
import { execFileSync } from "node:child_process";
import { appendFileSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { build, type Plugin } from "esbuild";

/** In KB. */
interface Size {
  readonly minified: number;
  readonly compressed: number;
}
type Sizes = ReadonlyMap<string, Size>;

/** What an app that only shows pages in the bones never loads: tools, looks with more than flat colors, and what code draws. */
const TOOLS = new Set([
  ...["./code", "./board", "./flesh", "./solid", "./web/board", "./web/letters", "./web/try"],
  ...["./lab", "./web/lab", "./sketch", "./chart", "./scene"],
]);
/** Whatever a part only asks for later, with `import()`, counts for itself. */
const withoutLater: Plugin = {
  name: "without what comes later",
  setup: ({ onResolve }) =>
    onResolve({ filter: /./ }, ({ kind, path }) =>
      kind === "dynamic-import" ? { path, external: true } : undefined,
    ),
};

const read = (path: string): unknown => JSON.parse(readFileSync(path, "utf8"));
/** All that this repository has in a folder, by the names under which an app imports it. */
async function sizesIn(folder: string): Promise<Sizes> {
  const { exports } = read(join(folder, "package.json")) as { exports: Record<string, string> };
  const parts = Object.entries(exports).filter(([, file]) => file.endsWith(".ts"));
  const core = parts.filter(([name]) => !TOOLS.has(name));
  const all = core.map(([, file], at) => `export * as e${at} from "${file}";`);
  const codes = [
    ...parts.map(([name, file]) => [name.slice(2), `export * from "${file}";`] as const),
    ["all", all.join("\n")] as const,
  ];
  const sizes = codes.map(async ([name, code]) => [name, await measure(code, folder)] as const);
  return new Map(await Promise.all(sizes));
}
async function measure(contents: string, resolveDir: string): Promise<Size> {
  const result = await build({
    stdin: { contents, resolveDir, loader: "ts" },
    bundle: true,
    minify: true,
    format: "esm",
    target: "es2022",
    write: false,
    plugins: [withoutLater],
  });
  const code = result.outputFiles[0]?.contents ?? new Uint8Array();
  return {
    minified: code.byteLength / 1024,
    compressed: gzipSync(code, { level: 9 }).byteLength / 1024,
  };
}
/** The same where this branch left `dev`. */
async function sizesBefore(): Promise<Sizes> {
  const folder = mkdtempSync(join(tmpdir(), "size-"));
  try {
    const base = execFileSync("git", ["merge-base", "HEAD", "origin/dev"], { encoding: "utf8" });
    const files = ["package.json", "src"];
    const input = execFileSync("git", ["archive", base.trim(), ...files], { maxBuffer: 2 ** 28 });
    execFileSync("tar", ["-x", "-C", folder], { input });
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
  cells.map((cell, at) => (at === 0 ? cell.padEnd(12) : cell.padStart(12))).join("");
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
