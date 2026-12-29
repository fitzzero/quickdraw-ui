// An app whose script that draws comes behind its page, as a bundler makes it that splits. A test says when that one comes, or that it
// doesn't. A strict policy only lets the app's own scripts run.
import { basename } from "node:path";
import { build } from "esbuild";
import { expect, type Locator, type Page } from "playwright/test";
import { openTrees } from "./aloud";
import type { App, State } from "./later-app";
import { quiet } from "./waits";

type Shown = Window & { app: App };
type How = Parameters<App["play"]>[0];
type Scripts = ReadonlyMap<string, string>;

const SIZE = { width: 390, height: 600 };
const HTML = `<!doctype html><html lang="en"><title>Dinner</title><style>body{margin:0}</style>
<div id="app" style="width:${SIZE.width}px;height:${SIZE.height}px"></div><script type="module" src="later-app.js"></script>`;
const POLICY = { "content-security-policy": "script-src 'self'" };

let scripts: Promise<Scripts> | undefined;
/** The scripts of the app, by their names. */
async function splitApp(): Promise<Scripts> {
  const { outputFiles } = await build({
    ...{ bundle: true, splitting: true, format: "esm", target: "es2022", write: false },
    ...{ entryPoints: ["browser/later-app.ts"], outdir: "later" },
  });
  return new Map(outputFiles.map(({ path, text }) => [basename(path), text]));
}
const ENGINE = /import\("\.\/engine-[^)]+\)/;

/** What goes wrong with the script that draws. */
interface Bad {
  /** So many times it doesn't come when a page asks for it. */
  readonly gone?: number;
  /** Somebody answers, but not with the script: the app has a new release by now, and that address leads nowhere. */
  readonly isWrong?: boolean;
  /** The app keeps that to itself. Vite lets it do so, and then `import()` gives nothing, and no error. */
  readonly isKept?: boolean;
}
export const NEVER = Number.POSITIVE_INFINITY;

export class Later {
  readonly page: Page;
  /** So often the page has asked for the script that draws. */
  asked = 0;
  /** What our code has said to whoever looks into the console. */
  readonly said: string[] = [];
  private left: number;
  private letCome = (): void => undefined;
  private readonly isHere: Promise<void>;
  private constructor(page: Page, { gone = 0 }: Bad) {
    [this.page, this.left] = [page, gone];
    this.isHere = new Promise((then) => {
      this.letCome = then;
    });
    page.on("console", (one) => {
      if (one.text().startsWith("quickdraw-ui")) {
        this.said.push(one.text());
      }
    });
  }
  /** Opens the app, and it doesn't play yet. The script that draws is late. */
  static async open(page: Page, bad: Bad = {}): Promise<Later> {
    const later = new Later(page, bad);
    scripts ??= splitApp();
    const all = await scripts;
    await openTrees(page);
    await page.setViewportSize(SIZE);
    await page.route("**/later/*", async (route) => {
      const name = basename(new URL(route.request().url()).pathname);
      if (name === "index.html") {
        await route.fulfill({ body: HTML, contentType: "text/html", headers: POLICY });
        return;
      }
      if (name.startsWith("engine-") && !(await later.answers())) {
        await (bad.isWrong
          ? route.fulfill({ status: 404, body: HTML, contentType: "text/html" })
          : route.abort("connectionfailed"));
        return;
      }
      const script = all.get(name) ?? "";
      const body = bad.isKept
        ? script.replace(ENGINE, (one) => `${one}.catch(() => undefined)`)
        : script;
      // A test can be over before the last one has come.
      await route.fulfill({ body, contentType: "text/javascript" }).catch(() => undefined);
    });
    await page.goto("/later/index.html");
    await page.waitForFunction(() => "app" in window);
    return later;
  }
  /** Whether the script comes now. When it's only late, that takes until a test lets it come. */
  private async answers(): Promise<boolean> {
    this.asked += 1;
    if (this.left > 0) {
      this.left -= 1;
      return false;
    }
    await this.isHere;
    return true;
  }
  /** From here on it comes, also for whoever waits already. */
  come(): void {
    this.left = 0;
    this.letCome();
  }
  /** The engine draws the page, and nothing is on its way any more. */
  async takesOver(): Promise<void> {
    await expect(this.canvas).toBeVisible();
    await quiet(this.page);
  }

  // --- the app

  play(how: How = {}): Promise<void> {
    return this.page.evaluate((all) => (window as unknown as Shown).app.play(all), how);
  }
  set(change: Partial<State>): Promise<void> {
    return this.page.evaluate((to) => (window as unknown as Shown).app.set(() => to), change);
  }
  now(): Promise<State> {
    return this.page.evaluate(() => (window as unknown as Shown).app.now());
  }
  setPlain(isPlain: boolean): Promise<void> {
    return this.page.evaluate((is) => (window as unknown as Shown).app.setPlain(is), isPlain);
  }
  wear(look: "bones" | "night"): Promise<void> {
    return this.page.evaluate((to) => (window as unknown as Shown).app.wear(to), look);
  }
  close(): Promise<void> {
    return this.page.evaluate(() => (window as unknown as Shown).app.close());
  }
  /** Who has begun to draw the page, one after the other. */
  drawn(): Promise<readonly string[]> {
    return this.page.evaluate(() => (window as unknown as Shown).app.drawn);
  }
  /** What nobody has caught. */
  failed(): Promise<readonly string[]> {
    return this.page.evaluate(() => (window as unknown as Shown).app.failed);
  }

  // --- what is on its page

  get canvas(): Locator {
    return this.page.locator("#app canvas");
  }
  /** What scrolls: the list of the dishes. */
  get list(): Locator {
    return this.page.locator("#app .v").first();
  }
  /** The chart tells its lanes as a list, too. */
  get dishes(): Locator {
    const more = this.page.getByRole("button", { name: "Me too" });
    return this.page.getByRole("listitem").filter({ has: more });
  }
  dish(name: string): Locator {
    return this.dishes.filter({ hasText: name });
  }
  button(name: string): Locator {
    return this.page.getByRole("button", { name, exact: true });
  }
  /** A press on it is one more vote for this dish. */
  meToo(name: string): Locator {
    return this.dish(name).getByRole("button", { name: "Me too" });
  }
  get field(): Locator {
    return this.page.getByRole("textbox", { name: "Something else?" });
  }
  /** Where each box stands: its left, its top, and how wide and high it is. */
  places(): Promise<readonly (readonly number[])[]> {
    return this.page.locator("#app [class^=b]").evaluateAll((all) =>
      all.map((one) => {
        const { x, y, width, height } = one.getBoundingClientRect();
        return [x, y, width, height];
      }),
    );
  }
}
type Places = Awaited<ReturnType<Later["places"]>>;
/** The farthest that any of them has gone. */
export const farthest = (before: Places, after: Places): number =>
  Math.max(...before.flat().map((one, k) => Math.abs(one - (after.flat()[k] ?? Number.NaN))));
