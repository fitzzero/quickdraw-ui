// What an app downloads: first all that it needs to begin, and then what only comes after that, with an `import()`.
import { resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { build, type BuildOptions, type Metafile } from "esbuild";

/** In KB. */
export interface Size {
  readonly minified: number;
  readonly compressed: number;
}
export interface Weight {
  readonly first: Size;
  readonly later: Size;
}

/** The first script, and all that a browser loads together with it. */
function firstOf({ outputs }: Metafile): ReadonlySet<string> {
  const all = Object.values(outputs).flatMap(({ imports }) => imports);
  const later = new Set(all.flatMap(({ path, kind }) => (kind === "dynamic-import" ? path : [])));
  // What comes later is an entry for esbuild, too.
  const first = new Set(
    Object.keys(outputs).filter((path) => outputs[path]?.entryPoint && !later.has(path)),
  );
  // Whatever comes in here on the way gets its turn as well.
  for (const file of first) {
    for (const { path, kind } of outputs[file]?.imports ?? []) {
      if (kind === "import-statement") {
        first.add(path);
      }
    }
  }
  return first;
}
function sizeOf(codes: readonly Uint8Array[]): Size {
  const code = Buffer.concat(codes);
  const compressed = code.byteLength === 0 ? 0 : gzipSync(code, { level: 9 }).byteLength;
  return { minified: code.byteLength / 1024, compressed: compressed / 1024 };
}
/**
 * Splits an app like a bundler does. What the first script shares with a later one stays in the first, as with Vite and Next.js. esbuild
 * makes a file of its own out of that. So whatever comes together is weighed together.
 */
export async function weigh(app: BuildOptions): Promise<Weight> {
  const { outputFiles, metafile, warnings } = await build({
    ...{ bundle: true, minify: true, splitting: true, format: "esm", target: "es2022" },
    ...{ outdir: "out", write: false, logLevel: "error", ...app },
    metafile: true,
  });
  if (warnings.length > 0) {
    throw new Error(`esbuild warns: ${warnings.map(({ text }) => text).join("\n")}`);
  }
  const first = new Set([...firstOf(metafile)].map((path) => resolve(path)));
  const codes = (isFirst: boolean): readonly Uint8Array[] =>
    (outputFiles ?? [])
      .filter(({ path }) => first.has(path) === isFirst)
      .map((one) => one.contents);
  return { first: sizeOf(codes(true)), later: sizeOf(codes(false)) };
}
