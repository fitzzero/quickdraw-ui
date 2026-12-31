// What all builds of an app have in common, whether somebody is still writing it or it's finished: the settings of esbuild, and one line
// for each mistake. No app sets any of this.
import type { BuildFailure, BuildOptions, Plugin } from "esbuild";
import { type Environment, MADE_IN } from "#node/found";

export type Esbuild = typeof import("esbuild");
/** What stands in the code in the place of each value of the environment. */
export type Values = Readonly<Record<string, string>>;
/** An app, and who builds it. */
export interface Given {
  readonly esbuild: Esbuild;
  readonly folder: string;
  /** What is set outside of the app's own list of values. */
  readonly environment: Environment;
}

/** What the code gets the address of, when it imports one. */
const FILES = [
  ...["avif", "gif", "ico", "jpeg", "jpg", "png", "svg", "webp"],
  ...["otf", "ttf", "woff", "woff2"],
  ...["mp3", "mp4", "wav", "webm", "pdf", "wasm"],
];
/** One of these. */
export const FILE = new RegExp(`\\.(?:${FILES.join("|")})$`);
/** Whatever an app can import, by the end of its name. */
export const KNOWN = new RegExp(`\\.(?:[cm]?[jt]sx?|css|json|txt|${FILES.join("|")})$`);
export const OPTIONS = {
  ...{ bundle: true, format: "esm", target: "es2022", charset: "utf8" },
  ...{ metafile: true, write: false, logLevel: "silent" },
  ...{ assetNames: `${MADE_IN}/[name]-[hash]`, publicPath: "/" },
  loader: Object.fromEntries(FILES.map((end) => [`.${end}`, "file"] as const)),
} as const satisfies BuildOptions;
/**
 * With this, a file takes the place of another one in our package (`#code-of` in package.json). And with a condition of one's own, esbuild
 * leaves out "module", which it takes by itself otherwise.
 */
export const DEVELOPS: string[] = ["quickdraw-ui-develops", "module"];

/** What runs first, when the app doesn't say that itself. It's no file, so it has a name that no file can have. */
export const MAIN = "quickdraw-ui:main";
const OURS = "quickdraw-ui";
/** esbuild calls what is no file by where that comes from, and then by its name. */
export const nameOf = (entry: string): string => (entry.endsWith(MAIN) ? MAIN : entry);

/** What esbuild has to know about an app. `main` is the code of `MAIN`. */
export const about = (folder: string, main: string): Plugin => ({
  name: OURS,
  setup: ({ onLoad, onResolve }) => {
    onResolve({ filter: /^quickdraw-ui:main$/ }, ({ path }) => ({ path, namespace: OURS }));
    onLoad({ filter: /./, namespace: OURS }, () => ({
      ...{ contents: main, resolveDir: folder, loader: "js" },
    }));
    onResolve({ filter: /\.css$/ }, ({ kind }) =>
      /^(?:import-statement|dynamic-import|require)/.test(kind)
        ? { errors: [{ text: "Code can't import a style sheet: name it in an HTML file" }] }
        : undefined,
    );
    // In a style sheet, "/paper.png" is an address of the site. It stands in `public`.
    onResolve({ filter: /^\// }, ({ kind, path }) =>
      kind === "url-token" ? { path, external: true } : undefined,
    );
  },
});

/** A mistake that esbuild can't find. It says its place as those do that esbuild finds. */
export class Mistake extends Error {
  readonly errors: readonly Said[];
  constructor(text: string, file: string, line?: number) {
    super(text);
    this.errors = [{ text, location: { file, line } }];
  }
}
/** What we need of a message. */
interface Said {
  readonly text: string;
  readonly location: { readonly file: string; readonly line?: number | undefined } | null;
}
const isFailure = (error: unknown): error is Pick<BuildFailure, "errors"> | Mistake =>
  error instanceof Error && "errors" in error && Array.isArray(error.errors);
const inOneLine = (words: string): string => words.replaceAll(/\s+/g, " ").trim();
/** What esbuild says, in one line with the file. `where` is the best guess when that doesn't say which one. */
export function lineOf({ location, text }: Said, where: string): string {
  if (location?.file.startsWith(`${OURS}:`)) {
    // Nobody has written that one. It only takes `app` out of the app's own file.
    return `${where}: there is no \`export const app = pages(...)\` in it`;
  }
  const { file = where, line } = location ?? {};
  return `${file}${line === undefined ? "" : `:${line}`}: ${inOneLine(text)}`;
}
/** Why it doesn't work: one line for each mistake. */
export function linesFor(error: unknown, where: string): readonly string[] {
  const all: readonly Said[] = isFailure(error) ? error.errors : [];
  const text = error instanceof Error ? error.message : String(error);
  return all.length > 0 ? all.map((one) => lineOf(one, where)) : [`${where}: ${inOneLine(text)}`];
}
/** Only the first of them. */
export const lineFor = (error: unknown, where: string): string => linesFor(error, where)[0] ?? "";
