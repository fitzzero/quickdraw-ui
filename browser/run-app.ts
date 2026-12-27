// An app that only exists for a test: one file beside the tests, in a page with nothing else on it.
import { build } from "esbuild";
import { expect, type Page } from "playwright/test";

const codes = new Map<string, Promise<string>>();
async function codeOf(file: string): Promise<string> {
  const { outputFiles } = await build({
    ...{ bundle: true, format: "iife", target: "es2022", write: false },
    entryPoints: [`browser/${file}`],
  });
  return outputFiles[0]?.text ?? "";
}
/** The app finds an element of this size, with the id "app". `data-plain` on it leaves the drawing to the browser. */
export async function runApp(
  page: Page,
  file: string,
  [wide, high]: readonly [wide: number, high: number],
  isPlain: boolean,
): Promise<void> {
  const code = codes.get(file) ?? codeOf(file);
  codes.set(file, code);
  await page.goto("/tried/index.html?empty");
  // Without its first words, a browser counts the height of a line in the way of the nineties.
  await page.setContent(
    `<!doctype html><div id="app"${isPlain ? " data-plain" : ""} style="width:${wide}px;height:${high}px"></div>`,
  );
  await page.addStyleTag({ content: "body{margin:0}" });
  await page.addScriptTag({ content: await code });
  if (!isPlain) {
    await expect(page.locator("canvas")).toBeVisible();
  }
}
