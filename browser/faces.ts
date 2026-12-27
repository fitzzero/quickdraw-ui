// What a test does with the pages of faces-app.ts, and what it finds there.
import { build } from "esbuild";
import { expect, type Locator, type Page } from "playwright/test";
import type { App, Look, Person, State } from "./faces-app";
import { Gallery } from "./gallery";

export type Shown = Window & App;
let code = "";
export interface Opened {
  readonly look?: Look;
  /** The browser draws it. */
  readonly isPlain?: boolean;
  /** Nobody wants to know what is wrong, as in an app that people use. */
  readonly isShipped?: boolean;
}
/** Opens the app. */
export async function open(
  page: Page,
  state: Partial<State>,
  { look = "round", isPlain = false, isShipped = false }: Opened = {},
): Promise<void> {
  if (!code) {
    const { outputFiles } = await build({
      ...{ bundle: true, format: "iife", target: "es2022", write: false },
      entryPoints: ["browser/faces-app.ts"],
    });
    code = outputFiles[0]?.text ?? "";
  }
  const asked = new URLSearchParams({ look, state: JSON.stringify(state) });
  await page.goto(
    `/box/index.html?${asked}${isPlain ? "&plain" : ""}${isShipped ? "&shipped" : ""}`,
  );
  const app = '<div id="app" style="width:390px;height:700px"></div>';
  await page.setContent(`<!doctype html><html lang="en"><title>Faces</title>${app}</html>`);
  await page.addStyleTag({ content: "body{margin:0}" });
  await page.addScriptTag({ content: code });
  if (!isPlain) {
    await expect(page.locator("canvas")).toBeVisible();
  }
}
export const set = (page: Page, more: Partial<State>): Promise<void> =>
  page.evaluate((state) => (window as unknown as Shown).set(state), more);
export const setPlain = (page: Page, isPlain: boolean): Promise<void> =>
  page.evaluate((is) => (window as unknown as Shown).setPlain(is), isPlain);

/** The box with this name in the drawing, by how many of them stand before it. */
export const boxes = (page: Page): Locator => page.locator("[data-picture],[data-letter]");
/** Waits until so many pictures are there. */
export async function there(page: Page, count: number): Promise<void> {
  await expect(page.locator("[data-picture=there]")).toHaveCount(count);
  // And until they are drawn.
  await page.evaluate(
    () =>
      new Promise((then) => {
        requestAnimationFrame(() => requestAnimationFrame(then));
      }),
  );
}
export const NAMES = "Ada Ben Cleo Dan Ella Finn Gia Hugo Iris Jon Kira Leo".split(" ");
export const people = (gallery: Gallery, count: number, name = "drawn"): readonly Person[] =>
  Array.from({ length: count }, (_, id) => {
    const says = NAMES[id % NAMES.length] ?? "";
    return { id, name: says, face: { src: gallery.at(name, id), says } };
  });
