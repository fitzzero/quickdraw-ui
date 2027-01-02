// What an app says about itself: which addresses it has, which color lies around its pages, and what each of them is called and shows. Only
// its own code knows that, so it runs here once.
import { basename, join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { Plugin } from "esbuild";
import {
  DEVELOPS,
  type Esbuild,
  FILE,
  lineFor,
  Mistake,
  OPTIONS,
  type Values,
} from "#node/esbuild";
import { heardFrom, wrongIn } from "#node/thread";
import type { Ahead, Unknown } from "#web/pages/ahead";
import type { Ground } from "#web/pages/look";

/** What an app says. */
export interface Said {
  /** The paths of its pages, such as "/dish/[id]". Where two fit, the one that says more comes first. */
  readonly paths: readonly string[];
  /** Nothing, when only a browser knows which look it wears. */
  readonly ground: Ground | undefined;
}
/** A page as nobody has opened it yet. */
export interface OnePage extends Omit<Ahead, "unknown"> {
  /** What nobody knows of it without a browser. That's no mistake, only less in its HTML. */
  readonly unknown: readonly { readonly what: Unknown["what"]; readonly why: Mistake }[];
}

/** This package, as this very program has it: src/ or dist/. */
const HOME = resolve(import.meta.dirname, "..");
const ours = (path: string): string => JSON.stringify(join(HOME, path));
/** Nobody has written this file, so no mistake is in there. */
const ASKS = "quickdraw-ui:asks";
/** `later` are the files whose code comes later. Without them, nobody asks for the pages themselves. */
function asks(app: string, later: readonly string[] | undefined): string {
  const files = later?.map(
    (one) => `${JSON.stringify(one)}: () => import(${JSON.stringify(`./${one}`)})`,
  );
  return `
import { app } from ${JSON.stringify(`./${app}`)};
import { toldBy } from ${ours("web/pages/develops")};
import { groundOf } from ${ours("web/pages/look")};
import { isPromise, resolveSkin } from ${ours("web/pages/wear")};
${files ? `import { pagesAhead } from ${ours("web/pages/ahead")};` : ""}
const told = toldBy.get(app);
if (!told) throw new Error("there is no \`export const app = pages(...)\` in it");
const { ways, options: { skin, start } } = told;
let ground;
try {
  const shared = start?.() ?? {};
  const day = resolveSkin(skin, undefined, { ...shared, here: { path: "/", from: undefined, wide: 0, isDark: false, goingTo: undefined } });
  const night = resolveSkin(skin, undefined, { ...shared, here: { path: "/", from: undefined, wide: 0, isDark: true, goingTo: undefined } });
  const [daySkin, nightSkin] = await Promise.all([isPromise(day) ? day : Promise.resolve(day), isPromise(night) ? night : Promise.resolve(night)]);
  ground = [groundOf(daySkin)[0], groundOf(nightSkin)[1]];
} catch {}
export const said = {
  ...{ paths: ways.map(({ path }) => path), ground },
  // With an \`await\`, Node writes nothing by itself into the console when somebody throws what is no error.
  pages: await ${files ? `pagesAhead(told, { ${files.join(", ")} })` : "[]"},
};
`;
}
/** The code of a page only comes when somebody goes there. So as long as nobody asks for the pages, it's not needed. */
const WITHOUT_LATER: Plugin = {
  name: "nothing that comes later",
  setup: ({ onResolve }) =>
    onResolve({ filter: /./ }, ({ kind, path }) =>
      kind === "dynamic-import" ? { path, external: true } : undefined,
    ),
};
/** What the code imports as a file has the address at which a browser finds it. So a page asks for the same picture before its script runs. */
const withAddresses = (folder: string, files: Values): Plugin => ({
  name: "the addresses of files",
  setup: ({ onLoad }) =>
    onLoad({ filter: FILE }, ({ path }) => {
      const contents = files[relative(folder, path).replaceAll("\\", "/")];
      return contents === undefined ? undefined : { contents, loader: "text" };
    }),
});

/** What only a browser has. Without a file for it, newer versions of Node have an empty `localStorage`. */
const ONLY_THERE =
  /\b(?:document|window|location|history|matchMedia|(?:local|session)Storage|HTMLElement|customElements|requestAnimationFrame) is not defined|'(?:get|set|remove)Item'/;
/** An app that has a mistake in what runs before anybody goes to a page. */
function mistakeIn(folder: string, app: string, error: unknown): Mistake {
  const { message, file = app, line } = wrongIn(folder, error);
  const why = ONLY_THERE.test(message)
    ? `${message}. This file also runs without a browser, so that belongs into src/main.ts`
    : message;
  return new Mistake(why, file, line);
}
const onePage = (folder: string, app: string, { unknown, ...page }: Ahead): OnePage => ({
  ...page,
  unknown: unknown.map(({ what, error }) => {
    const { message, file = page.file ?? app, line } = wrongIn(folder, error);
    return { what, why: new Mistake(message, file, line) };
  }),
});

/** An app's folder, and what stands in its code in the place of each value of the environment. */
export interface Asked {
  readonly esbuild: Esbuild;
  readonly folder: string;
  readonly define: Values;
  /** Where a browser finds the files that the code imports, each by its own path. */
  readonly files?: Values;
}
/** So long an app may take to say which pages it has, and then to draw all of them for each window, in milliseconds. */
const [PATIENCE, PATIENCE_FOR_ALL] = [10_000, 60_000];
async function ask(
  { esbuild, folder, define, files: addresses = {} }: Asked,
  app: string,
  later?: readonly string[],
): Promise<Said & { readonly pages: readonly Ahead[] }> {
  const { outputFiles } = await esbuild.build({
    ...{ ...OPTIONS, define, absWorkingDir: folder, outdir: "said", external: ["node:*"] },
    // As in a browser, code that comes later has a file of its own. In a single one, a mistake in there is another one the second time.
    ...{ conditions: DEVELOPS, splitting: true, outExtension: { ".js": ".mjs" } },
    ...{ publicPath: "", assetNames: "[name]-[hash]" },
    ...{
      sourcemap: "inline",
      sourcesContent: false,
      sourceRoot: pathToFileURL(join(folder, "said/")).href,
    },
    stdin: { contents: asks(app, later), resolveDir: folder, sourcefile: ASKS, loader: "js" },
    plugins: [withAddresses(folder, addresses), ...(later ? [] : [WITHOUT_LATER])],
  });
  const files = new Map(outputFiles.map(({ path, contents }) => [basename(path), contents]));
  const first = [...files].filter(([name]) => name === "stdin.mjs");
  const all = new Map([...first, ...files]);
  const patience = later ? PATIENCE_FOR_ALL : PATIENCE;
  return heardFrom<Said & { readonly pages: readonly Ahead[] }>(all, patience).catch(
    (error: unknown) => {
      throw mistakeIn(folder, app, error);
    },
  );
}
/** Which pages the app in this file has. It throws when there's a mistake in what runs before anybody goes to one. */
export async function saidIn(asked: Asked, app: string): Promise<Said> {
  const { paths, ground } = await ask(asked, app);
  return { paths, ground };
}
/** The same, with each page as nobody has opened it yet. `later` are the files of the app whose code comes later. */
export async function pagesIn(
  asked: Asked,
  app: string,
  later: readonly string[],
): Promise<Said & { readonly pages: readonly OnePage[] }> {
  const { pages, ...said } = await ask(asked, app, later);
  return { ...said, pages: pages.map((page) => onePage(asked.folder, app, page)) };
}
/** What an HTML is like without what nobody knows. */
const WITHOUT: Readonly<Record<Unknown["what"], string>> = {
  page: "is empty until its script runs",
  tab: "has no title until its script runs",
  about: "says nothing about the page",
};
/** One line for each reason. The same one can stand behind several pages, such as when it's in what all of them share. */
export const unknownIn = (pages: readonly OnePage[], app: string): readonly string[] =>
  Object.entries(WITHOUT).flatMap(([what, without]) => {
    const whys = new Map<string, readonly string[]>();
    for (const { path = "nowhere", unknown } of pages) {
      const found = unknown.find((one) => one.what === what);
      if (found) {
        const why = lineFor(found.why, app);
        whys.set(why, [...(whys.get(why) ?? []), path]);
      }
    }
    return Array.from(
      whys,
      ([why, paths]) => `${why}. So the HTML of ${paths.join(", ")} ${without}`,
    );
  });
