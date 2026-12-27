// Opens code in a browser, as the lab does, but without a server. So a picture never shows what another one is about to
// build, and several can be made at once.
import { build, type Plugin } from "esbuild";
import type { BrowserContext, Page } from "playwright";

/** Nothing is asked for there: all of it is answered right here. A browser trusts this address as it trusts the lab's. */
const HOME = "http://localhost/";

export interface Code {
  readonly html: string;
  /** What `main.js` is, and the folder in which it would stand. */
  readonly code: string;
  readonly folder: string;
  readonly plugins?: Plugin[];
}
export async function openCode(
  context: BrowserContext,
  { html, code, folder, plugins = [] }: Code,
): Promise<Page> {
  const { outputFiles } = await build({
    stdin: { contents: code, resolveDir: folder, loader: "ts" },
    ...{ bundle: true, write: false, format: "esm", target: "es2022", logLevel: "error", plugins },
  });
  const script = outputFiles[0]?.text ?? "";
  const page = await context.newPage();
  page.on("pageerror", (error) => {
    throw error;
  });
  await page.route("**/*", (route) =>
    route.request().url().endsWith("main.js")
      ? route.fulfill({ body: script, contentType: "text/javascript" })
      : route.fulfill({ body: html, contentType: "text/html" }),
  );
  await page.goto(HOME);
  return page;
}
