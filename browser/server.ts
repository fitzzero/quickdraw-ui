// The demo pages for the browser tests. `bun run dev` builds all of them anew for each page that somebody opens, and the tests
// open some thousand of them. On a machine with few cores, that took more time than most of the tests themselves. So here they
// are only built when something has changed.
import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { context } from "esbuild";

/** `playwright.config.ts` says which one, and has it from the path of this checkout. */
const PORT = Number(process.argv[2] ?? 3061);
/** Whose pages these are. */
const CHECKOUT = realpathSync(fileURLToPath(new URL("..", import.meta.url)));
const DEMOS = fileURLToPath(new URL("../demo", import.meta.url));
const TYPES: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
};

/** All that is built, by its path. When something is wrong with the code, that's nothing, so no test runs on an old page. */
let built: ReadonlyMap<string, Uint8Array> = new Map();
const demos = await context({
  // With all names as somebody has written them: a test counts by those, and an error says where it is.
  ...{ entryPoints: [join(DEMOS, "**/main.ts")], outbase: DEMOS, outdir: DEMOS },
  ...{ bundle: true, write: false, logLevel: "warning", loader: { ".md": "text" } },
  plugins: [
    {
      name: "keep",
      setup: ({ onEnd }) => {
        onEnd(({ outputFiles = [] }) => {
          built = new Map(outputFiles.map(({ path, contents }) => [path, contents]));
        });
      },
    },
  ],
});
await demos.rebuild();
// Whoever has the tests open in a window of their own goes on writing meanwhile.
if (process.env["CI"] === undefined) {
  await demos.watch();
}

const read = (path: string): Uint8Array | undefined =>
  existsSync(path) && statSync(path).isFile() ? readFileSync(path) : undefined;

// Some tests put all that a page shows into its address, and that can be far longer than what node takes by itself. It would
// say 431 and hang up, and now and then a browser waits for ever after that.
const server = createServer({ maxHeaderSize: 1024 * 1024 }, ({ url = "" }, response) => {
  const { pathname, search } = new URL(url, "http://localhost");
  if (pathname === "/checkout") {
    const isOurs = decodeURIComponent(search.slice(1)) === CHECKOUT;
    response.writeHead(isOurs ? 200 : 404, { "content-type": "application/json" });
    response.end(JSON.stringify({ checkout: CHECKOUT }));
    return;
  }
  const path = join(DEMOS, pathname.endsWith("/") ? `${pathname}index.html` : pathname);
  const body = built.get(path) ?? read(path);
  response.writeHead(body ? 200 : 404, { "content-type": TYPES[extname(path)] ?? "text/plain" });
  response.end(body);
});
// Without this, a run would test the pages of whoever was here first, and nobody would say so.
server.on("error", async (error: NodeJS.ErrnoException) => {
  if (error.code !== "EADDRINUSE") {
    throw error;
  }
  const answer = await fetch(`http://127.0.0.1:${PORT}/checkout`).catch(() => undefined);
  const { checkout } = ((await answer?.json().catch(() => undefined)) ?? {}) as {
    checkout?: string;
  };
  const other =
    checkout === undefined ? "something else has it" : `${checkout} has its pages there`;
  console.error(`Port ${PORT} is for the tests of ${CHECKOUT}, but ${other}. Stop that first.`);
  process.exit(1);
});
server.listen(PORT, "127.0.0.1");

// When somebody stops the tests all of a sudden, nobody stops this. The next ones would find it, with pages from long ago.
const starter = process.ppid;
setInterval(() => {
  if (process.ppid !== starter) {
    process.exit();
  }
}, 1000);
