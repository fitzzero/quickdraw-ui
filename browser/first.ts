// Somebody on a slow line. They see a page of a finished app as soon as its HTML is there, and its scripts only come when the test says so.
import { readdirSync, readFileSync } from "node:fs";
import { type Locator, type Page, test as base, expect } from "playwright/test";
import { Reader } from "./develop";
import { Copy } from "./develop-copy";
import { type Sends, Site, versionIn } from "./finished-site";
import { setLetters, USUAL } from "./letter-size";

/** Where the app says that it stands. */
export const DINNER = "https://dinner.test";
/** The app in browser/first, as it stands in a folder of its own. */
export const FIRST: Readonly<Record<string, string>> = {
  ...Object.fromEntries(
    readdirSync("browser/first").map((name) => [
      `src/${name}`,
      readFileSync(`browser/first/${name}`, "utf8"),
    ]),
  ),
  ".env": `PUBLIC_SITE=${DINNER}`,
};
export const [PHONE, DESK] = [
  { width: 390, height: 600 },
  { width: 1000, height: 700 },
];

/** Sends an HTML up to here, and the rest of it once somebody says so. */
export function inTwo(html: string, at: number, status = 200): readonly [Sends, () => void] {
  let more = (): void => undefined;
  const gate = new Promise<void>((then) => {
    more = then;
  });
  const sends: Sends = (_, response) => {
    response.writeHead(status, { "content-type": "text/html; charset=utf-8" });
    response.write(html.slice(0, at));
    void gate.then(() => response.end(html.slice(at)));
  };
  return [sends, more];
}

/** What has become of the elements that somebody has marked. */
interface Become {
  /** Those that aren't there any more, and those that stand elsewhere now, or have another size. */
  readonly gone: readonly string[];
  readonly moved: readonly string[];
  /** Those that have come since then, but for more rows of a list, and for what only lets something scroll. */
  readonly fresh: readonly string[];
}
type Marked = Window & { marked: Map<Element, DOMRect> };

export class Slow {
  readonly page: Page;
  readonly reader: Reader;
  /** Who sends the pages. */
  address: string;
  /** The scripts come. */
  letGo = (): void => undefined;
  private gate = Promise.resolve();
  private held = /^/;
  constructor(page: Page, address: string) {
    [this.page, this.reader, this.address] = [page, new Reader(page), address];
  }
  /** Whoever stands in between keeps a browser from taking a script out of what it has kept. So each time, all of them have to come. */
  async begin(): Promise<void> {
    await this.page.route("**/assets/*.js", async (route) => {
      await (this.held.test(route.request().url()) && this.gate);
      await route.continue();
    });
  }
  async end(): Promise<void> {
    this.letGo();
    await this.page.unrouteAll({ behavior: "ignoreErrors" });
  }
  /** From here on, no script comes, or none with such an address. */
  hold(held = /^/): void {
    this.held = held;
    this.gate = new Promise((then) => {
      this.letGo = then;
    });
  }
  /** All of the HTML is there, and any pre-script choice has settled. */
  async isWhole(): Promise<void> {
    await this.page.waitForFunction(
      () => document.readyState !== "loading" && !document.head.querySelector("[data-veil]"),
    );
  }
  async open(path: string, held?: RegExp): Promise<void> {
    this.hold(held);
    await this.page.goto(this.address + path, { waitUntil: "commit" });
    await this.isWhole();
  }
  /** The scripts come, and the page runs. */
  async begins(): Promise<void> {
    this.letGo();
    await expect(this.page.locator("#app")).not.toHaveClass(/still/);
  }
  /** What draws it has come as well. */
  async run(): Promise<void> {
    await this.begins();
    await expect(this.page.locator("canvas").first()).toBeVisible();
  }

  // --- the page

  /** One of its rows, by its name. */
  row(name: string): Locator {
    return this.page.getByRole("listitem").filter({ has: this.text(name) });
  }
  /** Its first rows, each with all that stands in it. */
  async rows(count = 2): Promise<readonly string[]> {
    const all = await this.page.getByRole("listitem").allInnerTexts();
    return all.slice(0, count).map((one) => one.replaceAll(/\s+/g, " "));
  }
  text(says: string): Locator {
    return this.page.getByText(says, { exact: true });
  }
  mark(): Promise<void> {
    return this.page.evaluate(() => {
      const all = document.querySelectorAll("#app > .b0, #app > .b0 *");
      const marked = new Map(Array.from(all, (one) => [one, one.getBoundingClientRect()]));
      Object.assign(window, { marked });
    });
  }
  become(): Promise<Become> {
    return this.page.evaluate(() => {
      const { marked } = window as unknown as Marked;
      const nameOf = ({ localName, className, textContent }: Element): string =>
        `${localName}.${className} ${textContent?.slice(0, 20)}`;
      const isElsewhere = ([one, before]: readonly [Element, DOMRect]): boolean => {
        const now = one.getBoundingClientRect();
        // More rows only make what they stand in longer.
        const names = one.matches(":is(.v,.w) *")
          ? ["x", "y", "width"]
          : ["x", "y", "width", "height"];
        return names.some((name) => {
          const [was, is] = [before, now].map((rect) => rect[name as "x"]) as [number, number];
          return Math.abs(was - is) > 0.5;
        });
      };
      const isRow = (one: Element): boolean => {
        const row = one.closest(".r");
        return row !== null && !marked.has(row);
      };
      const all = [...document.querySelectorAll("#app > .b0, #app > .b0 *")];
      return {
        gone: [...marked.keys()].filter((one) => !one.isConnected).map(nameOf),
        moved: [...marked].filter(isElsewhere).map(([one]) => nameOf(one)),
        fresh: all
          .filter((one) => !marked.has(one) && !isRow(one) && !one.matches(".v,.w,.in"))
          .map(nameOf),
      };
    });
  }
}

interface Built {
  readonly copy: Copy;
  readonly sends: Sends;
}
/** Builds an app of these files, for as long as somebody needs it. */
const builtOf =
  (files: Readonly<Record<string, string>>) =>
  // oxlint-disable-next-line no-empty-pattern -- Playwright reads out of this what a fixture needs.
  async ({}: object, give: (built: Built) => Promise<void>): Promise<void> => {
    const copy = new Copy(files);
    try {
      await copy.build();
      await give({ copy, sends: versionIn(copy.folder) });
    } finally {
      await copy.end();
    }
  };
/** The same app in an HTML of its own, as docs/develop.md says it. But its script waits for nothing. */
const OWN = {
  ...FIRST,
  "src/main.ts": `import { app } from "./app";\napp.play(document.getElementById("app")!);`,
  "index.html": `<!doctype html>
<html lang="de">
  <head>
    <meta charset="utf-8" />
    <meta http-equiv="Content-Security-Policy" content="script-src 'self'" />
    <meta name="description" content="For all pages" />
    <style>body { margin: 0 } #app { position: fixed; inset: 0 }</style>
    <script type="module" async src="src/main.ts"></script>
  </head>
  <body>
    <main id="app" class="mine">One moment</main>
    <form action="/about"><input name="find" aria-label="Find it elsewhere" /></form>
  </body>
</html>`,
};
interface Given {
  readonly site: Site;
  readonly slow: Slow;
  readonly copy: Copy;
  readonly own: Built;
}
/** All tests of a worker share one finished app, and each of them has a server of its own. */
export const test = base.extend<Given, { built: Built }>({
  built: [builtOf(FIRST), { scope: "worker", timeout: 120_000 }],
  own: builtOf(OWN),
  copy: ({ built: { copy } }, give) => give(copy),
  site: async ({ built: { sends } }, give) => {
    const site = new Site(sends);
    await site.start();
    await give(site);
    site.stop();
  },
  slow: async ({ page, site }, give) => {
    const slow = new Slow(page, site.address);
    await slow.begin();
    await give(slow);
    await slow.end();
  },
});

/** Opens a page, does something there, and then its script comes. */
type Before = (slow: Slow, path: string, does: () => Promise<void>) => Promise<void>;
/** With larger letters, all that scrolls on a page is another box. So the page is written anew right after its script has come. */
export function atEachSize(tests: (before: Before) => void): void {
  for (const letters of [USUAL, USUAL * 2]) {
    test.describe(`with letters ${letters / USUAL} times as large`, () => {
      tests(async (slow, path, does) => {
        await slow.open(path);
        await setLetters(slow.page, letters);
        await does();
        await slow.run();
        expect(slow.reader.mistakes).toEqual([]);
      });
    });
  }
}
