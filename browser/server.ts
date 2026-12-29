// The demo pages for the browser tests, all of them built once. `bun run dev` builds them anew for each page that somebody
// opens, so one always sees what one has just written. But the tests open some thousand pages, and on a machine with few
// cores that took more time than most of the tests themselves.
import { existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

/** The same as for `bun run dev`. Whoever has that running already gets the tests on it, with whatever they write. */
const PORT = 3061;
const DEMOS = fileURLToPath(new URL("../demo", import.meta.url));
const TYPES: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
};

// With all names as somebody has written them: a test counts by those, and an error says where it is.
const { outputFiles } = await build({
  ...{ entryPoints: [join(DEMOS, "**/main.ts")], outbase: DEMOS, outdir: DEMOS },
  ...{ bundle: true, write: false, logLevel: "warning" },
});
const built = new Map(outputFiles.map(({ path, contents }) => [path, contents]));
const read = (path: string): Uint8Array | undefined =>
  existsSync(path) && statSync(path).isFile() ? readFileSync(path) : undefined;

createServer(({ url = "" }, response) => {
  const { pathname } = new URL(url, "http://localhost");
  const path = join(DEMOS, pathname.endsWith("/") ? `${pathname}index.html` : pathname);
  const body = built.get(path) ?? read(path);
  response.writeHead(body ? 200 : 404, { "content-type": TYPES[extname(path)] ?? "text/plain" });
  response.end(body);
}).listen(PORT, "127.0.0.1");
