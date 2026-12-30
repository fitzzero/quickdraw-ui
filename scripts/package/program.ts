// The program that comes with the package, for the app of docs/develop.md: it shows the app, and makes finished files of it. From npm,
// nothing of that is TypeScript any more, so it's tried there once more.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { filesOn } from "../examples";

const wrong = (what: string, said: string): Error =>
  new Error(`In an app from npm, ${what}. The program says:\n${said}`);

/** `home` is a folder with the package in its node_modules, and without esbuild. */
export async function tryProgram(home: string, name: string): Promise<void> {
  const app = join(home, "dinner");
  for (const [file, text] of Object.entries(filesOn(readFileSync("docs/develop.md", "utf8")))) {
    mkdirSync(dirname(join(app, file)), { recursive: true });
    writeFileSync(join(app, file), text);
  }
  const bin = join(home, "node_modules", name, "bin/quickdraw-ui.js");
  let said = "";
  const start = (...words: readonly string[]) => {
    said = "";
    const program = spawn("node", [bin, ...words], { cwd: app });
    [program.stdout, program.stderr].forEach((one) =>
      one.on("data", (text) => (said += String(text))),
    );
    return program;
  };
  const build = async (): Promise<unknown> =>
    ((await once(start("build"), "close")) as unknown[])[0];

  if ((await build()) !== 1 || !said.includes("npm install --save-dev esbuild")) {
    throw wrong("nobody hears that esbuild is missing", said);
  }
  mkdirSync(join(app, "node_modules"));
  symlinkSync(resolve("node_modules/esbuild"), join(app, "node_modules/esbuild"));
  if ((await build()) !== 0 || !existsSync(join(app, "dist/404.html"))) {
    throw wrong("there are no finished files", said);
  }

  const program = start("dev", "--port", "0");
  try {
    const site = await new Promise<string>((then, fail) => {
      program.stdout.on("data", () => /http:\/\/localhost:\d+/.exec(said)?.forEach(then));
      program.once("close", () => fail(wrong("it ends at once", said)));
    });
    const read = async (path: string): Promise<string> => {
      const answer = await fetch(site + path, { headers: { accept: "text/html" } });
      return answer.ok ? answer.text() : "";
    };
    const page = await read("/dish/1");
    const [, main = "/none"] = /<script type="module" src="([^"]+)"/.exec(page) ?? [];
    // What hears of a change, and what brings that into a page.
    for (const [path, has] of [
      ["/assets/changes.js", "visibilitychange"],
      [main, "develops"],
    ] as const) {
      if (!(await read(path)).includes(has)) {
        throw wrong(`${path} of the page isn't what it should be`, said);
      }
    }
  } finally {
    program.kill();
  }
}
