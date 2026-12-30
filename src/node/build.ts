// `quickdraw-ui build`: finished files for any host, in dist/. Each page is an HTML of its own, with its title and with all scripts that it
// begins with, and two lists beside them say what a host does with each address (lists.ts). What is in a file of `assets` stands in its
// name, so a browser may keep it for good. All of it is made in memory first. So when there's a mistake, what was there before stays.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { NOT_FOUND } from "#node/answers";
import { about, type Given, lineFor, lineOf, MAIN, OPTIONS } from "#node/esbuild";
import { copiedFrom, put, refuseOthers } from "#node/folder";
import { environmentIn, findIn, type Found, MADE_IN, PUBLIC, valuesOf } from "#node/found";
import { type Around, askedIn, htmlOf, withLast, withTitle } from "#node/html";
import { fileFor, HEADERS, headersFor, REDIRECTS, redirectsFor, unreadIn } from "#node/lists";
import { laterIn, laterThan, type Outputs, outputsOf, weigh, withImports } from "#node/outputs";
import { type OnePage, pagesIn } from "#node/ways";

const TO = "dist";
const LISTS = [HEADERS, REDIRECTS];
/** An HTML of the app's own says itself what it's called. */
const ITSELF = { file: undefined, title: undefined };
/** An app with one page and without addresses. */
const ALONE: Awaited<ReturnType<typeof pagesIn>> = {
  ...{ paths: ["/"], ground: undefined },
  pages: [{ path: "/", ...ITSELF, wrong: undefined }],
};

const mainFor = ({ app }: Found): string => `import { app } from ${JSON.stringify(`./${app}`)};
app.play(document.getElementById("app"));`;

/** How large a page is, in KB as somebody downloads it. */
export interface Weight {
  /** Its path. The one that stands at all other addresses is `nowhere`, as in the app's code. */
  readonly page: string;
  /** What has to be there before it works, and what only comes behind that. */
  readonly first: number;
  readonly later: number;
}
export interface Built {
  readonly pages: readonly Weight[];
  /** What could be a mistake, although it works. One line for each. */
  readonly doubts: readonly string[];
}
const NOWHERE = "nowhere";
/** The same reason can stand behind several pages, such as when it's in what all of them share. */
function untitledIn(pages: readonly OnePage[], app: string): readonly string[] {
  const whys = new Map<string, string[]>();
  for (const { path = NOWHERE, wrong } of pages) {
    if (wrong) {
      const why = lineFor(wrong, app);
      whys.set(why, [...(whys.get(why) ?? []), path]);
    }
  }
  return [...whys].map(
    ([why, paths]) =>
      `${why}. So the HTML of ${paths.join(", ")} has no title until its script runs`,
  );
}
/** Lines of the app's own that do nothing, and those that Cloudflare leaves out without a word. */
function unreadBy(redirects: string): readonly string[] {
  const { wrong, tooMany } = unreadIn(redirects);
  return [
    ...wrong.map((line) => `${PUBLIC}/${REDIRECTS}: no host can do what this says: ${line}`),
    ...(tooMany.length > 0
      ? [
          `${REDIRECTS}: Cloudflare reads 100 lines from the first one with a ":" or a "*" on, and leaves out the last ${tooMany.length}, from "${tooMany[0]}" on`,
        ]
      : []),
  ];
}

/** An HTML as it goes out, and all scripts and style sheets that it begins with. */
interface Html {
  readonly text: string;
  readonly needs: readonly string[];
}
/** Each HTML names all that its page begins with. So a browser asks for all of it at once. */
function finished(
  of: string,
  { file, title }: Pick<OnePage, "file" | "title">,
  outputs: Outputs,
  around: Around,
): Html {
  const text = htmlOf(of, around);
  const named = [...outputs.keys()].filter((address) => text.includes(`"${address}"`));
  const its = file === undefined ? undefined : around.at.get(file);
  const needs = withImports(outputs, its === undefined ? named : [...named, its]);
  const links = needs.flatMap((address) =>
    named.includes(address) ? [] : `  <link rel="modulepreload" href="${address}" />\n  `,
  );
  const called = title === undefined ? text : withTitle(text, title);
  return { text: withLast(called, links.join("")), needs };
}
/** What the app says itself in one of the two lists. */
function ownList(folder: string, name: string): string {
  const file = join(folder, PUBLIC, name);
  return existsSync(file) ? readFileSync(file, "utf8") : "";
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
  const around: Around = { found, ground: said.ground, at };
  const files = new Map<string, string | Uint8Array>();
  const others = said.pages.flatMap(({ file }) => (file && at.get(file)) ?? []);
  const pages = said.pages.map((page): Weight => {
    const { text, needs } = finished("", page, outputs, around);
    files.set(page.path === undefined ? NOT_FOUND : fileFor(page.path), text);
    const later = laterThan(outputs, needs, others);
    return {
      page: page.path ?? NOWHERE,
      ...{ first: weigh(outputs, needs), later: weigh(outputs, later) },
    };
  });
  for (const { path, entry } of documents) {
    const file = fileFor(path);
    // Hosts send that one for each address that they don't have, and then it's the app that says what stands there.
    if (file !== NOT_FOUND || app === undefined) {
      files.set(file, finished(entry, ITSELF, outputs, around).text);
    }
  }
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
    ...unreadBy(redirects),
  ];
  return { pages, doubts };
}
