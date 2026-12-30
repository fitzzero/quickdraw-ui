// An app as its files are now, for whoever develops it: its code, the HTML around its pages, and what an open page knows of the two. All
// of that is made in memory, and nothing of it is ever a file. Which address gets what, develop.ts says.
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { Bundles, type Made as Bundled, nameFor, withLately } from "#node/bundles";
import { type Esbuild, KNOWN, lineFor, MADE_IN, MAIN, type Values } from "#node/esbuild";
import { type Environment, environmentIn, findIn, type Found, PLACES, valuesOf } from "#node/found";
import { sourcesIn, usualHtml, withAddresses, withFirst, withLast } from "#node/html";
import { isHalfWritten, Live } from "#node/live";
import { type Said, saidIn } from "#node/ways";
import { type Way, waysOf, wordsIn } from "#web/pages/address";
import type { Made } from "#web/develop/changes";

/** Where an open page waits for the next change. */
export const CHANGES = `/${MADE_IN}/changes`;
/** So many files stay that aren't in the last build. A page can be loading right now, but nobody needs those of yesterday. */
const BEFORE = 2000;

/** What one build has made of it. */
interface All extends Bundled {
  readonly found: Found;
  /** Nothing, for an app without pages. */
  readonly said: Said | undefined;
  readonly ways: readonly Way<string>[];
}
export interface Developing {
  readonly esbuild: Esbuild;
  readonly folder: string;
  /** What is set outside of the app's own list of values. */
  readonly environment: Environment;
}
/** What runs first in a page. What the app says there itself comes after that, because our script in the page has to know the app first. */
export function mainFor({ app, main }: Pick<Found, "app" | "main">): string {
  const begins = [
    `import { app } from ${JSON.stringify(`./${app}`)};`,
    "globalThis.develops?.with?.(app);",
  ];
  const own =
    main === undefined
      ? [
          `import { watch } from "@fitzzero/quickdraw-ui/checks";`,
          `app.play(document.getElementById("app"), { checks: watch(console.warn) });`,
        ]
      : [`import(${JSON.stringify(`./${main}`)});`];
  return [...begins, ...own].join("\n");
}

export class AppNow {
  readonly live: Live<All>;
  /** What is at each address, also what was in a build before this one. */
  readonly files = new Map<string, Uint8Array>();
  private readonly about: Developing;
  private bundles: Bundles | undefined;
  /** What this one is for. For something else, there's a new one. */
  private bundlesFor = "";

  /** It throws when there's no app in this folder. */
  constructor(about: Developing) {
    this.about = about;
    const { app, html = "" } = findIn(about.folder);
    this.live = new Live({
      make: () => this.make(),
      whyOf: (error, saved) => lineFor(error, saved || (app ?? html)),
      isHalf: (file) => isHalfWritten(join(about.folder, file)),
    });
  }

  private async make(): Promise<All> {
    const { esbuild, folder, environment } = this.about;
    const found = findIn(folder);
    const values = valuesOf(environmentIn(folder, environment), "development");
    const about = { begins: beginsOf(found), main: mainFor(found) };
    const says = JSON.stringify([about, values]);
    if (!this.bundles || says !== this.bundlesFor) {
      await this.bundles?.close();
      this.bundles = new Bundles(esbuild, folder, about, values);
      this.bundlesFor = says;
    }
    const made = await this.bundles.make();
    this.keep(made);
    const said = await this.said(found, made, values);
    const ways = waysOf(Object.fromEntries((said?.paths ?? []).map((path) => [path, path])));
    return { ...made, found, said, ways };
  }
  /** An open page has to load for another app. So that runs here first: with a mistake in there, nothing of the page would stay. */
  private said({ app }: Found, { own }: Bundled, values: Values): Promise<Said> | Said | undefined {
    const { esbuild, folder } = this.about;
    const { last } = this.live;
    if (app === undefined) {
      return undefined;
    }
    const isSame = last?.own.at.get(MAIN) === own.at.get(MAIN);
    return isSame && last?.said ? last.said : saidIn(esbuild, folder, app, values);
  }
  private keep({ own, packages }: Bundled): void {
    const { files } = this;
    const text = new TextDecoder();
    for (const [address, contents] of [...packages.files, ...own.files]) {
      const isCode = address.endsWith(".js") && own.files.has(address);
      const made =
        files.get(address) ?? (isCode ? Buffer.from(withLately(text.decode(contents))) : contents);
      // The newest ones stand last.
      files.delete(address);
      files.set(address, made);
    }
    const most = own.files.size + packages.files.size + BEFORE;
    for (const address of [...files.keys()].slice(0, Math.max(0, files.size - most))) {
      files.delete(address);
    }
  }
  /**
   * Somebody has saved this. Only what a build has read counts, and what the app is found by. Otherwise a server that writes a database
   * into the same folder would begin a build with each row. While something is wrong, whatever can be imported counts, because one of
   * them can be missing.
   */
  saved(file: string): boolean {
    const { last, mistake } = this.live;
    // It can also be a folder that somebody has made anew.
    const isIn = (all: readonly string[] = []): boolean =>
      all.some((one) => one === file || one.startsWith(`${file}/`));
    const isPlace = PLACES.includes(file) || file === "tsconfig.json" || file.endsWith(".html");
    const isPackages = isIn(last?.packages.inputs);
    const isWrong = last === undefined || mistake !== undefined;
    // Without a dot in its name, it's a folder, or was one.
    const isKnown = KNOWN.test(file) || !/\.[^/]*$/.test(file);
    const counts = isPlace || isPackages || isIn(last?.own.inputs) || (isWrong && isKnown);
    if (counts) {
      if (isPackages || last === undefined) {
        this.bundles?.forget();
      }
      this.live.save(file);
    }
    return counts;
  }
  async close(): Promise<void> {
    await this.bundles?.close();
  }

  // --- what a page gets

  /** An HTML file as it is now, with the addresses of what it asks for. Without `of`, it's the one around the pages of the app. */
  private htmlOf(of: string, { own: { at }, found, said }: All): string {
    const { folder, html, main } = found;
    const file = of || html;
    const first = of === "" ? at.get(MAIN) : undefined;
    // An HTML of the app's own can name what runs first, and that's still for ours to begin.
    const addressOf = (source: string): string | undefined =>
      first !== undefined && source === main ? first : at.get(source);
    const text =
      file === undefined
        ? usualHtml(folder, said?.ground)
        : withAddresses(readFileSync(join(folder, file), "utf8"), file, folder, addressOf);
    return first === undefined || text.includes(`"${first}"`)
      ? text
      : withLast(text, `<script type="module" src="${first}"></script>\n  `);
  }
  /**
   * What a page knows of its code. `of` is the document that it is, if it's none of the app's pages. Its HTML says what it can't begin
   * without, so when that is another one, it has to load anew.
   */
  made(of: string): Made {
    const { last, mistake, saved } = this.live;
    const isThere = last?.found.documents.some(({ entry }) => entry === of) === true;
    const document = isThere ? of : "";
    const about = {
      ...{ of: document, root: last ? nameFor(this.htmlOf(document, last)) : "" },
      later: Object.fromEntries(last?.own.at ?? []),
      ...(mistake !== undefined && { mistake }),
    };
    return { id: nameFor(JSON.stringify(about)), saved, ...about };
  }
  /** The HTML at a path, and whether a page stands there. It waits until all is as in the files. */
  async htmlAt(path: string): Promise<{ readonly html: string; readonly isPage: boolean }> {
    await this.live.now();
    const { last } = this.live;
    // A host for plain files has a document at the name of its file as well.
    const document = [path, path.replace(/(?:\/index)?\.html$/, "")].flatMap(
      (one) => fits(last?.found.documents, one) ?? [],
    )[0];
    const made = this.made(document?.entry ?? "");
    const json = JSON.stringify(made).replaceAll("<", "\\u003c");
    const first = `<script id="quickdraw-ui-made" type="application/json">${json}</script>
    <script src="${CHANGES}.js"></script>\n    `;
    if (last === undefined) {
      // Nothing has ever worked, so there's only the mistake to see.
      const empty = "<!doctype html><title>One moment</title><body></body>";
      return { html: withFirst(empty, first), isPage: true };
    }
    const isPage = last.said ? fits(last.ways, path) !== undefined : path === "/";
    const html = withFirst(this.htmlOf(made.of, last), first);
    return { html, isPage: isPage || document !== undefined };
  }
}
const fits = <T>(ways: readonly Way<T>[] = [], pathname: string): Way<T> | undefined =>
  ways.find((way) => wordsIn(way, { pathname, search: "" }));
/** What the pages begin with, and each document of its own. What runs first in the app is asked for by `MAIN`, also when an HTML names it. */
function beginsOf({ folder, app, main, html, documents }: Found): readonly string[] {
  const files = [...(html === undefined ? [] : [html]), ...documents.map(({ entry }) => entry)];
  const all = files.flatMap((file) =>
    sourcesIn(readFileSync(join(folder, file), "utf8"), file, folder),
  );
  const theirs = all.filter((file) => app === undefined || file !== main);
  return [...(app === undefined ? [] : [MAIN]), ...new Set(theirs)];
}
/** The first script of each page, src/web/develop/changes.ts. */
export async function hearsWith(esbuild: Esbuild): Promise<string> {
  const { outputFiles } = await esbuild.build({
    ...{ entryPoints: [resolve(import.meta.dirname, "../web/develop/changes")] },
    ...{ bundle: true, write: false, format: "iife", target: "es2022", logLevel: "silent" },
  });
  return outputFiles[0]?.text ?? "";
}
