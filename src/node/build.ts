// `quickdraw-ui build`: finished files for any host, in dist/. Each page is an HTML of its own, with its title and with all scripts that it
// begins with, and two lists beside them say what a host does with each address (lists.ts). What is in a file of `assets` stands in its
// name, so a browser may keep it for good. All of it is made in memory first. So when there's a mistake, what was there before stays.
import { join } from "node:path";
import { againWith } from "#node/again";
import { about, type Given, lineOf, MAIN, OPTIONS } from "#node/esbuild";
import { htmlsOf, ITSELF, type Weight } from "#node/finished";
import { copiedFrom, ownList, put, refuseOthers } from "#node/folder";
import { environmentIn, findIn, type Found, MADE_IN, valuesOf } from "#node/found";
import { askedIn } from "#node/html";
import { HEADERS, headersFor, REDIRECTS, redirectsFor, unreadIn } from "#node/lists";
import { laterIn, outputsOf } from "#node/outputs";
import { pagesIn, untitledIn } from "#node/ways";

const TO = "dist";
const LISTS = [HEADERS, REDIRECTS];
/** An app with one page and without addresses. */
const ALONE: Awaited<ReturnType<typeof pagesIn>> = {
  ...{ paths: ["/"], ground: undefined },
  pages: [{ path: "/", ...ITSELF, wrong: undefined }],
};

const mainFor = ({ app }: Found): string => `import { app } from ${JSON.stringify(`./${app}`)};
app.play(document.getElementById("app"));`;

export interface Built {
  readonly pages: readonly Weight[];
  /** What could be a mistake, although it works. One line for each. */
  readonly doubts: readonly string[];
}
/** Makes finished files of the app in this folder. It throws when there's a mistake in it. */
export async function buildApp({ esbuild, folder, environment }: Given): Promise<Built> {
  const to = join(folder, TO);
  refuseOthers(to, TO);
  const found = findIn(folder);
  const { app, html = "", main = MAIN, documents } = found;
  const define = valuesOf(environmentIn(folder, environment), "production");
  // When the app has a file that runs first, esbuild begins with that one. If one of ours only imported it, it could be gone: whoever
  // has `"sideEffects": false` in their package.json doesn't need a file from which nobody takes anything.
  const begins = [...(app === undefined ? [] : [main]), ...askedIn(found)];
  const names = `${MADE_IN}/[name]-[hash]`;
  const built = await esbuild.build({
    ...{ ...OPTIONS, define, minify: true, splitting: true, absWorkingDir: folder, outdir: TO },
    ...{ entryNames: names, chunkNames: names, plugins: [about(folder, mainFor(found))] },
    entryPoints: begins.map((file) => (file === MAIN ? { in: MAIN, out: "main" } : `./${file}`)),
  });
  const outputs = outputsOf(built, folder, TO);
  const said = await (app === undefined
    ? ALONE
    : pagesIn({ esbuild, folder, define }, app, laterIn(outputs)));

  const at = new Map(
    [...outputs].flatMap(([address, { begins: file }]) =>
      file === undefined ? [] : [[file, address] as const],
    ),
  );
  const first = app && at.get(main);
  if (first) {
    at.set(MAIN, first);
  }
  const making = { found, ground: said.ground, at, outputs, again: await againWith(esbuild) };
  const { files, pages } = htmlsOf(said.pages, making);
  const paths = [...said.paths, ...documents.map(({ path }) => path)];
  const copied = copiedFrom(folder, LISTS).map((file) => `/${file}`);
  const redirects = redirectsFor(paths, copied, ownList(folder, REDIRECTS));
  files.set(HEADERS, headersFor(ownList(folder, HEADERS)));
  if (redirects !== "") {
    files.set(REDIRECTS, redirects);
  }
  outputs.forEach(({ contents }, address) => files.set(address.slice(1), contents));
  put(to, files, folder, LISTS);
  const doubts = [
    ...built.warnings.map((one) => lineOf(one, app ?? html)),
    ...untitledIn(said.pages, app ?? html),
    ...unreadIn(redirects),
  ];
  return { pages, doubts };
}
