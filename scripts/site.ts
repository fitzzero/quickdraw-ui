// The public page, https://fitzzero.github.io/quickdraw-ui/: what `bun run dev` shows, as files that any server can hand
// out, also from a folder of its own. It goes into site/, or into a new or empty folder that one names: bun run site /tmp/site
// `.github/workflows/pages.yml` sends it out with each release.
import {
  cpSync,
  existsSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { extname, join, resolve } from "node:path";
import { build } from "esbuild";

const FROM = "demo";
const OWN = "site";
const to = process.argv[2] ?? OWN;

/** The release at the top of the log. Between two of them, new lines stand in changes/, so that's the one before. */
function versionIn(log: string): string {
  const [, version] = /^## \[(.+?)\]/m.exec(log) ?? [];
  if (version === undefined) {
    throw new Error("CHANGELOG.md has no heading with a release.");
  }
  return version;
}
/** The version has a strip of its own below the lab, so it never lies over anything. */
const strip = (version: string): string => `
    <style>
      body {
        height: calc(100dvh - 24px - env(safe-area-inset-bottom));
      }
      html {
        background: light-dark(#ebe8e1, #0a0b0d);
      }
      footer {
        position: fixed;
        right: calc(12px + env(safe-area-inset-right));
        bottom: env(safe-area-inset-bottom);
        font:
          12px/24px system-ui,
          sans-serif;
        color: light-dark(#5f5c55, #9a9ea8);
      }
    </style>
    <footer>quickdraw-ui ${version}</footer>
  </body>`;

// Only site/ is ours to empty. In any other folder, everything is somebody's.
if (resolve(to) === resolve(OWN)) {
  rmSync(OWN, { recursive: true, force: true });
} else if (existsSync(to) && !(statSync(to).isDirectory() && readdirSync(to).length === 0)) {
  console.error(`${to} isn't an empty folder, so nothing was done. Name a new or an empty one.`);
  process.exit(1);
}
// Each page is one file with all of its code. In shared pieces, a board that was open during a release would ask for one that
// isn't there any more.
const { metafile } = await build({
  ...{ entryPoints: [`${FROM}/**/main.ts`], outbase: FROM, outdir: to, metafile: true },
  ...{ bundle: true, minify: true, target: "es2022", logLevel: "warning" },
  loader: { ".md": "text" },
});
cpSync(FROM, to, {
  recursive: true,
  filter: (path) => statSync(path).isDirectory() || ![".ts", ".js"].includes(extname(path)),
});
const lab = join(to, "index.html");
const html = readFileSync(lab, "utf8");
const version = versionIn(readFileSync("CHANGELOG.md", "utf8"));
writeFileSync(
  lab,
  html.replace(/\s*<\/body>/, () => strip(version)),
);
console.log(`${Object.keys(metafile.outputs).length} pages of ${version} are in ${to}/.`);
