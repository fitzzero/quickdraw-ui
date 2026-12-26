// What an app downloads for each entry, minified and compressed, against the limits
// in size-limits.json. Sizes are in KB.
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { build } from "esbuild";

const read = (path: string): unknown => JSON.parse(readFileSync(path, "utf8"));
const { exports } = read("package.json") as { exports: Record<string, string> };
const limits = read("size-limits.json") as Record<string, number>;
const entries = Object.entries(exports).filter(([, file]) => file.endsWith(".ts"));

async function measure(contents: string): Promise<{ minified: number; compressed: number }> {
  const result = await build({
    stdin: { contents, resolveDir: ".", loader: "ts" },
    bundle: true,
    minify: true,
    format: "esm",
    target: "es2022",
    write: false,
  });
  const code = result.outputFiles[0]?.contents ?? new Uint8Array();
  return {
    minified: code.byteLength / 1024,
    compressed: gzipSync(code, { level: 9 }).byteLength / 1024,
  };
}

const lines = entries.map(([name, file]) => ({
  name: name.slice(2),
  code: `export * from "${file}";`,
}));
// Optional tools that an app which only shows pages never loads.
const TOOLS = new Set(["./code", "./board", "./web/board", "./web/letters"]);
const core = entries.filter(([name]) => !TOOLS.has(name));
lines.push({
  name: "all",
  code: core.map(([, file], at) => `export * as e${at} from "${file}";`).join("\n"),
});

/** What is wrong with a size, or nothing. */
function verdict(compressed: number, limit: number | undefined): string {
  if (limit === undefined) {
    return "NO LIMIT";
  }
  return compressed > limit ? "TOO BIG" : "";
}

const row = (...cells: readonly string[]): string =>
  cells.map((cell, at) => (at === 0 ? cell.padEnd(12) : cell.padStart(12))).join("");

console.log(row("entry", "minified", "compressed", "limit"));
for (const { name, code } of lines) {
  const { minified, compressed } = await measure(code);
  const limit = limits[name];
  const wrong = verdict(compressed, limit);
  const sizes = [minified, compressed].map((kb) => `${kb.toFixed(1)} KB`);
  console.log(`${row(name, ...sizes, `${limit ?? "?"} KB`)}  ${wrong}`.trimEnd());
  if (wrong !== "") {
    process.exitCode = 1;
  }
}
if (process.exitCode === 1) {
  console.error(
    "Make it smaller, or raise the limit in size-limits.json and say why in the pull request.",
  );
}
