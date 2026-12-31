// An app as its files are now, for whoever develops it: its code, the HTML around its pages, and what an open page knows of the two. All
// of that is made in memory, and nothing of it is ever a file. Which address gets what, develop.ts says.
import { join, resolve } from "node:path";
import { Bundles, type Made as Bundled, nameFor, withLately } from "#node/bundles";
import { type Esbuild, type Given, KNOWN, lineFor, MAIN, type Values } from "#node/esbuild";
import { appNameIn, environmentIn, findIn, type Found, PLACES, valuesOf } from "#node/found";
import { askedIn, guarded, htmlOf, withFirst } from "#node/html";
import { withoutEnding } from "#node/lists";
import { isHalfWritten, Live } from "#node/live";
import { type Said, saidIn } from "#node/ways";
import { type Way, waysOf, wordsIn } from "#web/pages/address";
import { CHANGES, type Made, MADE_ID } from "#web/develop/made";

/** So many files stay that aren't in the last build. A page can be loading right now, but nobody needs those of yesterday. */
const BEFORE = 2000;

/** What one build has made of it. */
interface All extends Bundled {
  readonly found: Found;
  /** Nothing, for an app without pages. */
  readonly said: Said | undefined;
  /**
   * What stands where, as in the finished files: the one that says more comes first, whether it's a page or a document of its own. That one
   * names its file, and a page of the app has none.
   */
  readonly ways: readonly Way<string>[];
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
  private readonly about: Given;
  private bundles: Bundles | undefined;
  /** What this one is for. For something else, there's a new one. */
  private bundlesFor = "";

  /** It throws when there's no app in this folder. */
  constructor(about: Given) {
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
    const begins = [...(found.app === undefined ? [] : [MAIN]), ...askedIn(found)];
    const about = { begins, main: mainFor(found) };
    const says = JSON.stringify([about, values]);
    if (!this.bundles || says !== this.bundlesFor) {
      await this.bundles?.close();
      this.bundles = new Bundles(esbuild, folder, about, values);
      this.bundlesFor = says;
    }
    const made = await this.bundles.make();
    this.keep(made);
    const said = await this.said(found, made, values);
    const pages = (said?.paths ?? ["/"]).map((path) => [path, ""] as const);
    const documents = found.documents.map(({ path, entry }) => [path, entry] as const);
    const ways = waysOf(Object.fromEntries([...pages, ...documents]));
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
    return isSame && last?.said ? last.said : saidIn({ esbuild, folder, define: values }, app);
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

  /**
   * What a page knows of its code. `of` is the document that it is, if it's none of the app's pages. Its HTML says what it can't begin
   * without, so when that is another one, it has to load anew.
   */
  made(of: string): Made {
    const { last, mistake, saved } = this.live;
    const isThere = last?.found.documents.some(({ entry }) => entry === of) === true;
    const document = isThere ? of : "";
    const app = appNameIn(this.about.folder);
    const about = {
      ...{ of: document, root: last ? nameFor(htmlNow(document, last)) : "" },
      ...(app !== undefined && { app }),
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
    const way = fits(last?.ways, path) ?? fits(last?.found.documents, withoutEnding(path));
    const made = this.made(way?.entry ?? "");
    const json = JSON.stringify(made).replaceAll("<", "\\u003c");
    const first = `<script id="${MADE_ID}" type="application/json">${json}</script>
    <script src="${CHANGES}.js"></script>\n    `;
    if (last === undefined) {
      // Nothing has ever worked, so there's only the mistake to see.
      const empty = "<!doctype html><title>One moment</title><body></body>";
      return { html: withFirst(empty, first), isPage: true };
    }
    // The same policy as in the finished files, so nobody hears only then that it stops something.
    const html = guarded(withFirst(htmlNow(made.of, last), first));
    return { html, isPage: way !== undefined };
  }
}
const htmlNow = (of: string, { own: { at }, found, said }: All): string =>
  htmlOf(of, { found, ground: said?.ground, at });
const fits = <T>(ways: readonly Way<T>[] = [], pathname: string): Way<T> | undefined =>
  ways.find((way) => wordsIn(way, { pathname, search: "" }));
/** The first script of each page, src/web/develop/changes.ts. */
export async function hearsWith(esbuild: Esbuild): Promise<string> {
  const { outputFiles } = await esbuild.build({
    ...{ entryPoints: [resolve(import.meta.dirname, "../web/develop/changes")] },
    ...{ bundle: true, write: false, format: "iife", target: "es2022", logLevel: "silent" },
  });
  return outputFiles[0]?.text ?? "";
}
