// `quickdraw-ui build`: finished files for any host, in one folder. Each page is an HTML of its own, with all that one sees of it at first and
// all scripts that it begins with, and two lists beside them say what a host does with each address (lists.ts). What is in a file of `assets`
// stands in its name, so a browser may keep it for good. All of it is made in memory first. So when there's a mistake, what was there before
// stays.
import { againWith, firstWith } from "#node/again";
import { coreIn } from "#node/core";
import { about, type Given, lineOf, MAIN, OPTIONS } from "#node/esbuild";
import { htmlsOf, ITSELF, refuseHeavy, type Weight } from "#node/finished";
import { copiedFrom, MARK, ownList, placeFor, put, TO } from "#node/folder";
import { environmentIn, findIn, type Found, MADE_IN, valuesOf } from "#node/found";
import { askedIn } from "#node/html";
import { HEADERS, headersFor, REDIRECTS, redirectsFor, unreadIn } from "#node/lists";
import { addressesIn, laterIn, outputsOf } from "#node/outputs";
import { pagesIn, unknownIn } from "#node/ways";

const LISTS = [HEADERS, REDIRECTS];
/** An app with one page and without addresses. */
const ALONE: Awaited<ReturnType<typeof pagesIn>> = {
  ...{ paths: ["/"], ground: undefined },
  pages: [{ path: "/", ...ITSELF }],
};

const mainFor = ({ app }: Found): string => `import { app } from ${JSON.stringify(`./${app}`)};
app.play(document.getElementById("app"));`;

export interface Building extends Given {
  /** The folder to fill. The app's own one counts as here. */
  readonly to?: string | undefined;
  /** So much a page may need at most before it works, in KB. */
  readonly atMost?: number | undefined;
}
export interface Built {
  readonly pages: readonly Weight[];
  /** What could be a mistake, although it works. One line for each. */
  readonly doubts: readonly string[];
}
/** Makes finished files of the app in this folder. It throws when there's a mistake in it. */
export async function buildApp(asked: Building): Promise<Built> {
  const { esbuild, folder, environment, to = TO, atMost = Number.POSITIVE_INFINITY } = asked;
  const home = placeFor(folder, to);
  const found = findIn(folder);
  const { app, html = "", main = MAIN, documents } = found;
  const values = environmentIn(folder, environment);
  const define = valuesOf(values, "production");
  // When the app has a file that runs first, esbuild begins with that one. If one of ours only imported it, it could be gone: whoever
  // has `"sideEffects": false` in their package.json doesn't need a file from which nobody takes anything.
  const begins = [...(app === undefined ? [] : [main]), ...askedIn(found)];
  const names = `${MADE_IN}/[name]-[hash]`;
  const { forPages } = (await coreIn(folder)) ?? {};
  const built = await esbuild.build({
    ...{ ...OPTIONS, define, minify: true, splitting: true, absWorkingDir: folder, outdir: TO },
    ...{
      entryNames: names,
      chunkNames: names,
      plugins: [about(folder, mainFor(found)), ...(forPages ? [forPages] : [])],
    },
    entryPoints: begins.map((file) => (file === MAIN ? { in: MAIN, out: "main" } : `./${file}`)),
  });
  const outputs = outputsOf(built, folder, TO);
  const asking = { esbuild, folder, define, files: addressesIn(built, TO) };
  const said = await (app === undefined ? ALONE : pagesIn(asking, app, laterIn(outputs)));

  const at = new Map(
    [...outputs].flatMap(([address, { begins: file }]) =>
      file === undefined ? [] : [[file, address] as const],
    ),
  );
  const first = app && at.get(main);
  if (first) {
    at.set(MAIN, first);
  }
  const { ground, paths } = said;
  const [again, own] = await Promise.all([againWith(esbuild), firstWith(esbuild)]);
  const making = { found, ground, at, outputs, again, first: own, paths, environment: values };
  const { files: htmls, extraAssets, pages, doubts } = htmlsOf(said.pages, making);
  refuseHeavy(pages, atMost);
  const all = [...paths, ...documents.map(({ path }) => path)];
  const copied = copiedFrom(folder, LISTS).map((file) => `/${file}`);
  const redirects = redirectsFor(all, copied, ownList(folder, REDIRECTS));
  const files = new Map<string, string | Uint8Array>([
    // This one is there first, because the next build knows the folder by it.
    [HEADERS, `${MARK}\n${headersFor(ownList(folder, HEADERS))}`],
    ...htmls,
    ...extraAssets,
    ...(redirects === "" ? [] : [[REDIRECTS, redirects] as const]),
    ...Array.from(outputs, ([address, { contents }]) => [address.slice(1), contents] as const),
  ]);
  put(home, files, folder, LISTS);
  const warnings = built.warnings.map((one) => lineOf(one, app ?? html));
  const unknown = unknownIn(said.pages, app ?? html);
  return { pages, doubts: [...warnings, ...unknown, ...doubts, ...unreadIn(redirects)] };
}
