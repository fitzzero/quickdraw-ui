// An app with several pages, as a bundler splits it, and the server that it comes from. A test says when a file comes, or that it's gone.
import { basename } from "node:path";
import { build } from "esbuild";
import { expect, type Locator, type Page, type Route, test } from "playwright/test";
import type { Shown } from "./going-app";

export const APP = "http://app.test";
/** A strict one: only what comes from the app itself runs, and it only asks its own server. */
const POLICY = { "content-security-policy": "script-src 'self'; connect-src 'self'" };
const HTML = `<!doctype html><html lang="en"><meta charset="utf-8" /><title>One moment</title><link rel="canonical" href="/" />
<style>body{margin:0}</style><div id="app" style="position:fixed;inset:0">One moment</div>`;
/** What isn't a page of the app: a document of its own at the same site, and another site. */
const other = (name: string): string =>
  `<!doctype html><html lang="en"><title>${name}</title><h1>${name}</h1>`;

let files: Promise<ReadonlyMap<string, string>> | undefined;
async function splitApp(): Promise<ReadonlyMap<string, string>> {
  const { outputFiles } = await build({
    ...{ bundle: true, splitting: true, format: "esm", target: "es2022", write: false },
    ...{ entryPoints: ["browser/going-app.ts"], outdir: "going" },
  });
  return new Map(outputFiles.map(({ path, text }) => [basename(path), text]));
}
/**
 * What the server does with something in the place of sending it: it says that there's no such thing, it sends its HTML for it, it's
 * broken, it has too much to do, or it isn't there at all. Or it takes its time, until a test lets go.
 */
type Does = "gone" | "html" | "broken" | "busy" | "away" | Promise<void> | undefined;

export class Going {
  readonly page: Page;
  /** All that anybody has asked for, by its path, one after the other. */
  readonly asked: string[] = [];
  /** So often this tab has loaded a whole document. */
  loads = 0;
  /** What nobody has caught. */
  readonly mistakes: string[] = [];
  /** `path` is that of a file, such as "/v1/dish-4F2A.js", or of an address. */
  does: (path: string) => Does = () => undefined;
  /** Each version of the app has files of its own, and the server only has the last one. */
  private version = 1;

  constructor(page: Page) {
    this.page = page;
    page.on("request", (request) => {
      this.loads += Number(request.isNavigationRequest());
    });
    page.on("pageerror", ({ message }) => this.mistakes.push(message));
  }
  /** Opens the app at this address, and waits for its page. */
  static async open(page: Page, address = "/", title = "Dishes"): Promise<Going> {
    const app = new Going(page);
    await app.serve();
    await page.goto(APP + address);
    await expect(page).toHaveTitle(title);
    await expect(page.locator("canvas")).toBeVisible();
    app.loads = 0;
    return app;
  }
  /** For all tabs, because somebody can open another one. */
  async serve(): Promise<void> {
    files ??= splitApp();
    const all = await files;
    await this.page
      .context()
      .route("http://elsewhere.test/**", (route) =>
        route.fulfill({ contentType: "text/html", body: other("Another site") }),
      );
    await this.page.context().route(`${APP}/**`, async (route) => {
      const { pathname } = new URL(route.request().url());
      this.asked.push(pathname);
      const does = this.does(pathname);
      await (does instanceof Promise ? does : undefined);
      // A test can be over before the last one has come.
      await this.answer(route, pathname, all, does).catch(() => undefined);
    });
  }
  private answer(
    route: Route,
    path: string,
    all: ReadonlyMap<string, string>,
    does: Does,
  ): Promise<void> {
    const own = `/v${this.version}/`;
    const html = `${HTML}<script type="module" src="${own}going-app.js"></script></html>`;
    const page = { contentType: "text/html", headers: POLICY, body: html };
    if (does === "away") {
      return route.abort("connectionrefused");
    }
    if (does === "broken" || does === "busy") {
      const [status, name] = does === "busy" ? [429, "Too many requests"] : [502, "Bad gateway"];
      return route.fulfill({ status, contentType: "text/html", body: other(name) });
    }
    if (does === "html") {
      return route.fulfill(page);
    }
    const isFile = path.startsWith("/v");
    if (does === "gone" || (isFile && !path.startsWith(own))) {
      return route.fulfill({ status: 404, body: "Not found" });
    }
    if (isFile) {
      return route.fulfill({
        contentType: "text/javascript",
        body: all.get(basename(path)) ?? "",
      });
    }
    if (path.startsWith("/api/dish/")) {
      const id = Number(basename(path));
      return route.fulfill(id > 60 ? { status: 404 } : { body: `Dish ${id}` });
    }
    return route.fulfill(
      path === "/kitchen" ? { contentType: "text/html", body: other("The kitchen") } : page,
    );
  }
  /** The server has a new version of the app from here on. */
  deploy(): void {
    this.version += 1;
  }
  /** Holds everything whose path has this in it. What comes back lets it go. */
  hold(part: string): () => void {
    let letGo = (): void => undefined;
    const held = new Promise<void>((then) => {
      letGo = then;
    });
    const before = this.does;
    this.does = (path) => (path.includes(part) ? held : before(path));
    return letGo;
  }
  /** How often somebody has asked for something with this in its path. */
  times(part: string): number {
    return this.asked.filter((path) => path.includes(part)).length;
  }

  // --- what is on its pages

  link(name: string): Locator {
    return this.page.getByRole("link", { name, exact: true });
  }
  button(name: string): Locator {
    return this.page.getByRole("button", { name, exact: true });
  }
  title(name: string): Locator {
    return this.page.getByRole("heading", { name, exact: true });
  }
  field(name: string): Locator {
    return this.page.getByRole("textbox", { name, exact: true });
  }
  /** What scrolls: the list of the dishes. */
  get list(): Locator {
    return this.page.getByRole("group", { name: "Dishes", exact: true });
  }
  /** Where something begins, from the upper edge of the window. */
  async topOf(what: Locator): Promise<number> {
    return Math.round((await what.boundingBox())?.y ?? Number.NaN);
  }
  /** Whoever goes there sees this page, at this address. */
  async isAt(title: string, address: string): Promise<void> {
    await expect(this.title(title)).toBeVisible();
    await expect(this.page).toHaveURL(APP + address);
  }
  /** The same, once the whole document has come anew. For that, somebody may have to ask the server again first. */
  async isLoadedAt(title: string, address: string): Promise<void> {
    await this.page.waitForURL(APP + address);
    await this.title(title).waitFor();
    await this.isAt(title, address);
  }
  /** All that the browser keeps with the address, also for others. */
  state(): Promise<Record<string, unknown>> {
    return this.page.evaluate(() => history.state as Record<string, unknown>);
  }
  /** Counts how often anybody writes something into the history, from now on. */
  async countWrites(): Promise<() => Promise<number>> {
    const counts = await this.page.evaluateHandle(() => {
      const all = { times: 0 };
      for (const name of ["pushState", "replaceState"] as const) {
        const own = history[name].bind(history);
        history[name] = (...what) => {
          all.times += 1;
          own(...what);
        };
      }
      return all;
    });
    return async () => (await counts.jsonValue()).times;
  }
  /** Calls something of the app, as its own code would. */
  call<T>(does: (shown: Shown) => T): Promise<T> {
    return this.page.evaluate(`(${String(does)})(window)`);
  }
}
/** With no mistake that nobody has caught. */
export function going(
  name: string,
  use: (going: Going) => Promise<void>,
  address = "/",
  title = "Dishes",
): void {
  test(name, async ({ page }) => {
    const all = await Going.open(page, address, title);
    await use(all);
    expect(all.mistakes).toEqual([]);
  });
}
