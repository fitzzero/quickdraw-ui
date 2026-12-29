// Opens code in a browser, as the lab does, but without a server. So a picture never shows what another one is about to
// build, and several can be made at once.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { build, type Plugin } from "esbuild";
import type { BrowserContext, Page } from "playwright";

/** Nothing is asked for there: all of it is answered right here. A browser trusts this address as it trusts the lab's. */
const HOME = "http://localhost/";

/** The letters of these pictures. They look much like those of a phone or a computer, and are the same on every machine. */
const FONT = readFileSync(
  "node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
);
const FACE =
  "<style>@font-face { font-family: Inter; src: url(inter.woff2); font-weight: 100 900 }</style>";
/** Whatever asks for the letters of the device gets these. */
const inInter: Plugin = {
  name: "letters that are the same everywhere",
  setup: ({ onLoad }) =>
    onLoad({ filter: /\.ts$/ }, ({ path }) => {
      const code = readFileSync(path, "utf8");
      return code.includes("system-ui")
        ? { contents: code.replaceAll("system-ui", "Inter, system-ui"), loader: "ts" }
        : undefined;
    }),
};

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
  // The engine measures its letters right at the beginning, so they have to be there by then.
  const contents = `await document.fonts.load("16px Inter");\n${code}`;
  const { outputFiles } = await build({
    stdin: { contents, resolveDir: folder, loader: "ts" },
    ...{ bundle: true, write: false, format: "esm", target: "es2022", logLevel: "error" },
    plugins: [...plugins, inInter],
  });
  const files = [
    { end: "main.js", body: outputFiles[0]?.text ?? "", contentType: "text/javascript" },
    { end: "inter.woff2", body: FONT, contentType: "font/woff2" },
    ...readdirSync(folder)
      .filter((name) => name.endsWith(".svg"))
      .map((name) => ({
        ...{ end: name, body: readFileSync(join(folder, name)), contentType: "image/svg+xml" },
      })),
  ];
  const itself = {
    body: html.replace('<meta charset="utf-8" />', `$&${FACE}`),
    contentType: "text/html",
  };
  const page = await context.newPage();
  page.on("pageerror", (error) => {
    throw error;
  });
  await page.route("**/*", (route) => {
    const { body, contentType } =
      files.find(({ end }) => route.request().url().endsWith(end)) ?? itself;
    return route.fulfill({ body, contentType });
  });
  await page.goto(HOME);
  return page;
}
