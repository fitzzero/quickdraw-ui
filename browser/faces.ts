// What a test does with the pages of faces-app.ts, and what it finds there.
import { build } from "esbuild";
import { expect, type Page, test } from "playwright/test";
import type { App, Look, Person, State } from "./faces-app";
import type { Gallery } from "./gallery";
import { expectSame, shifted } from "./pictures";

export type Shown = Window & App;
export interface Opened {
  readonly look?: Look;
  /** The browser draws it. */
  readonly isPlain?: boolean;
  /** Nobody wants to know what is wrong, as in an app that people use. */
  readonly isShipped?: boolean;
  /** The page is there before the app is, because a build wrote it. */
  readonly isWritten?: boolean;
}
let code = "";
/** Opens the app. */
export async function open(
  page: Page,
  state: Partial<State>,
  { look = "round", isPlain, isShipped, isWritten }: Opened = {},
): Promise<void> {
  if (!code) {
    const { outputFiles } = await build({
      ...{ bundle: true, format: "esm", target: "es2022", write: false },
      entryPoints: ["browser/faces-app.ts"],
    });
    code = outputFiles[0]?.text ?? "";
  }
  const asked = new URLSearchParams({ look, state: JSON.stringify(state) });
  const marks = { plain: isPlain, shipped: isShipped, written: isWritten };
  for (const [name, is] of Object.entries(marks)) {
    if (is) {
      asked.set(name, "");
    }
  }
  await page.goto(`/box/index.html?${asked}`);
  const app = '<div id="app" style="width:100%;height:700px"></div>';
  await page.setContent(
    `<!doctype html><html lang="en"><title>Faces</title><style>body{margin:0}</style>${app}</html>`,
  );
  await page.addScriptTag({ content: code, type: "module" });
  await expect(page.locator("body[data-is-open]")).toHaveCount(1);
  await expect(page.locator("canvas")).toBeVisible({ visible: !isPlain });
}
/** Whoever draws the page, one sees and hears the same. */
export function always(
  name: string,
  use: (page: Page, how: { readonly isPlain: boolean }) => Promise<void>,
): void {
  for (const isPlain of [false, true]) {
    test(`${name} (drawn by the ${isPlain ? "browser" : "engine"})`, async ({ page }) => {
      await use(page, { isPlain });
    });
  }
}
export const set = (page: Page, more: Partial<State>): Promise<void> =>
  page.evaluate((state) => (window as unknown as Shown).set(state), more);
export const wear = (page: Page, look: Look): Promise<void> =>
  page.evaluate((name) => (window as unknown as Shown).wear(name), look);
export const saidIn = (page: Page): Promise<readonly string[]> =>
  page.evaluate(() => (window as unknown as Shown).said);
export async function setPlain(page: Page, isPlain: boolean): Promise<void> {
  await page.evaluate((is) => (window as unknown as Shown).setPlain(is), isPlain);
  await expect(page.locator("canvas")).toBeVisible({ visible: !isPlain });
}

interface Counts {
  /** How often the engine has drawn the page. */
  readonly pictures: number;
  /** In how many frames of the screen something of ours ran. */
  readonly frames: number;
}
/** Counts from the beginning on, so somebody has to call it before the app opens. */
export async function counting(page: Page): Promise<() => Promise<Counts>> {
  await page.addInitScript(() => {
    const counts = { pictures: 0, frames: 0 };
    Object.assign(window, { counts });
    const { prototype } = WebGL2RenderingContext;
    // Each picture begins with that.
    const [begin, ask] = [prototype.viewport, window.requestAnimationFrame];
    prototype.viewport = function first(...sizes): void {
      counts.pictures++;
      begin.apply(this, sizes);
    };
    window.requestAnimationFrame = (then) =>
      ask.call(window, (time) => {
        counts.frames++;
        then(time);
      });
  });
  return () => page.evaluate(() => ({ ...(window as unknown as { counts: Counts }).counts }));
}

/** Waits for the next two pictures of the screen. */
export const settled = (page: Page): Promise<void> =>
  page.evaluate(
    () =>
      new Promise<void>((then) => {
        requestAnimationFrame(() => requestAnimationFrame(() => then()));
      }),
  );
/** Waits until so many pictures are there, and one sees them. */
export async function there(page: Page, count: number): Promise<void> {
  await expect(page.locator("[data-picture=there]")).toHaveCount(count);
  await settled(page);
}
/** Whoever draws the page, one sees the same. After that, it's drawn as before. */
export async function looksTheSame(page: Page, isPlain: boolean): Promise<Buffer> {
  await settled(page);
  const own = await page.screenshot();
  await setPlain(page, !isPlain);
  await settled(page);
  const other = await page.screenshot();
  await setPlain(page, isPlain);
  const [html, engine] = isPlain ? [own, other] : [other, own];
  await expectSame(page, test.info(), { html, engine });
  return own;
}
/** How far a color may be off on average, because each of them makes a picture smaller in its own way. */
const OFF = 2.5;
/** The edge lies over the picture, and Firefox rounds that one in its own way. */
const EDGE = 3;

/** Every picture lies where it does in the HTML, and not a pixel beside that. */
export async function expectOnPixels(
  page: Page,
  pictures: { readonly html: Buffer; readonly engine: Buffer },
  count: number,
  isLeftOut: (src: string) => boolean = () => false,
): Promise<void> {
  const clips = await page.locator("[data-picture]").evaluateAll(
    (found, by) =>
      found.map((box) => {
        const { x, y, width, height } = box.getBoundingClientRect();
        const clip = { x: x + by, y: y + by, width: width - by * 2, height: height - by * 2 };
        return { clip, src: box.querySelector("img")?.src ?? "" };
      }),
    EDGE,
  );
  expect(clips).toHaveLength(count);
  for (const { clip, src } of clips) {
    if (!isLeftOut(src)) {
      const [best] = await shifted(page, pictures, clip);
      expect.soft(best, src).toMatchObject({ across: 0, down: 0 });
      expect.soft(best?.off, src).toBeLessThan(OFF);
    }
  }
}

/** Where every box is. */
export const placesIn = (page: Page): Promise<readonly string[]> =>
  page.locator('#app [class^="b"]').evaluateAll((all) =>
    all.map((box) => {
      const { x, y, width, height } = box.getBoundingClientRect();
      return [x, y, width, height].join(" ");
    }),
  );

const NAMES = "Ada Ben Cleo Dan Ella Finn Gia Hugo Iris Jon Kira Leo".split(" ");
/** So many people. Each of them has a picture of their own. */
export const people = (gallery: Gallery, count: number, name = "sized"): readonly Person[] =>
  Array.from({ length: count }, (_, id) => {
    const says = NAMES[id % NAMES.length] ?? "";
    return { id, name: says, face: { src: gallery.at(name, id), says } };
  });
/** The same without any picture, so one sees their letters. */
export const letters = (all: readonly Person[]): readonly Person[] =>
  all.map((one) => ({ ...one, face: one.face && { ...one.face, src: null } }));
