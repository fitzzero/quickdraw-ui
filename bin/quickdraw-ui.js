#!/usr/bin/env node
// The program of this package: `quickdraw-ui dev`, `quickdraw-ui build` and `quickdraw-ui start`. What it does stands in src/node. Here, it
// only finds the app's own copy of this package, and esbuild, which nothing else in the package needs.
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const NODE = 22;
const ESBUILD = "0.27.0";

function end(why) {
  console.error(why);
  process.exit(1);
}
if (Number.parseInt(process.versions.node, 10) < NODE) {
  end(`quickdraw-ui needs Node ${NODE} or newer for this, and this is ${process.versions.node}.`);
}
/** Where something is for whoever stands in this folder. */
function find(folder, name) {
  try {
    return createRequire(join(folder, "package.json")).resolve(name);
  } catch (error) {
    if (error.code === "MODULE_NOT_FOUND") {
      return undefined;
    }
    throw error;
  }
}
const own = fileURLToPath(new URL("../package.json", import.meta.url));
/** In a repository with several apps, this program can have come with another one of them. */
const home = dirname(find(process.cwd(), "@fitzzero/quickdraw-ui/package.json") ?? own);

/** Only whoever builds something asks for it. So an image with a finished app needs none. */
function findEsbuild() {
  const path = find(process.cwd(), "esbuild") ?? find(home, "esbuild");
  if (path === undefined) {
    return end("quickdraw-ui needs esbuild for this: npm install --save-dev esbuild");
  }
  const esbuild = createRequire(path)(path);
  if (esbuild.version.localeCompare(ESBUILD, "en", { numeric: true }) < 0) {
    return end(
      `quickdraw-ui needs esbuild ${ESBUILD} or newer for this, and this is ${esbuild.version}: npm install --save-dev esbuild@latest`,
    );
  }
  return esbuild;
}

/** From GitHub, the package is TypeScript as somebody has written it, and Node reads none of that inside of node_modules. */
async function fromSource() {
  const { outputFiles } = await findEsbuild().build({
    ...{ entryPoints: [join(home, "src/node/program.ts")], absWorkingDir: home },
    ...{ bundle: true, write: false, platform: "node", format: "esm" },
    // It finds other files of the package from there.
    define: { "import.meta.dirname": JSON.stringify(join(home, "src/node")) },
  });
  return import(`data:text/javascript,${encodeURIComponent(outputFiles[0].text)}`);
}
const made = join(home, "dist/node/program.js");
const { run } = existsSync(made) ? await import(pathToFileURL(made).href) : await fromSource();
const { version } = JSON.parse(readFileSync(join(home, "package.json"), "utf8"));
process.exitCode = await run({
  ...{ esbuild: findEsbuild, version, folder: process.cwd(), words: process.argv.slice(2) },
});
