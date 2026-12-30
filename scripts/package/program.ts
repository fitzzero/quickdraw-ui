// The program that comes with the package, for the app of docs/develop.md: it shows the app, makes finished files of it, and sends them. And
// so does the app's own server. From npm, nothing of that is TypeScript any more, so it's tried there once more.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { type AddressInfo, createServer } from "node:net";
import { dirname, join, resolve } from "node:path";
import { setTimeout } from "node:timers/promises";
import { filesOn } from "../examples";

/** Not each program says at which port it listens. So it gets one that is free right now. */
async function freePort(): Promise<number> {
  const server = createServer();
  server.listen(0);
  await once(server, "listening");
  const { port } = server.address() as AddressInfo;
  // bun runs this, and in some of its versions, none of these gives the server back.
  const isOver = once(server, "close");
  server.close();
  await isOver;
  return port;
}
/** So often somebody asks a program that has just begun, with so many milliseconds in between. */
const [TRIES, PAUSE] = [400, 50];
/** What somebody who opens this page gets, with the status before it. */
type Opens = (path: string) => Promise<string>;

/** Runs programs in this folder, one after the other. */
class Programs {
  readonly port: number;
  private readonly folder: string;
  private said = "";

  constructor(folder: string, port: number) {
    [this.folder, this.port] = [folder, port];
  }
  private begin(words: readonly string[]) {
    this.said = "";
    const program = spawn("node", words, {
      ...{ cwd: this.folder, env: { ...process.env, PORT: `${this.port}` } },
    });
    [program.stdout, program.stderr].forEach((one) =>
      one.on("data", (text) => (this.said += String(text))),
    );
    return program;
  }
  /** Says what is wrong when this isn't so. */
  expect(isSo: boolean, what: string): void {
    if (!isSo) {
      throw new Error(`In an app from npm, ${what}. The program says:\n${this.said}`);
    }
  }
  /** Runs one to its end, and gives back all that it has said, with its number before that. */
  async run(...words: readonly string[]): Promise<string> {
    const [ended] = (await once(this.begin(words), "close")) as [number | null];
    return `${ended} ${this.said}`;
  }
  /** Asks one that listens, and then stops it as a host does. Its number comes back. */
  async during(
    words: readonly string[],
    ask: (opens: Opens) => Promise<void>,
  ): Promise<number | null> {
    const program = this.begin(words);
    const ended = once(program, "close") as Promise<[number | null]>;
    const opens: Opens = async (path) => {
      const headers = { accept: "text/html" };
      const answer = await fetch(`http://localhost:${this.port}${path}`, { headers });
      return `${answer.status} ${await answer.text()}`;
    };
    const isThere = (): Promise<boolean> =>
      opens("/").then(
        () => true,
        () => setTimeout(PAUSE, false),
      );
    try {
      for (let tries = 0; !(await isThere()); tries += 1) {
        const isWaiting = program.exitCode === null && tries < TRIES;
        this.expect(isWaiting, `nobody answers after \`${words.join(" ")}\``);
      }
      await ask(opens);
    } finally {
      program.kill();
    }
    return (await ended)[0];
  }
}

/** `home` is a folder with the package in its node_modules, and without esbuild. */
export async function tryProgram(home: string, name: string): Promise<void> {
  const app = join(home, "dinner");
  for (const [file, text] of Object.entries(filesOn(readFileSync("docs/develop.md", "utf8")))) {
    mkdirSync(dirname(join(app, file)), { recursive: true });
    writeFileSync(join(app, file), text);
  }
  const bin = join(home, "node_modules", name, "bin/quickdraw-ui.js");
  const programs = new Programs(app, await freePort());
  const esbuild = join(app, "node_modules/esbuild");

  const without = await programs.run(bin, "build");
  programs.expect(
    without.startsWith("1 ") && without.includes("npm install --save-dev esbuild"),
    "nobody hears that esbuild is missing",
  );
  mkdirSync(dirname(esbuild));
  symlinkSync(resolve("node_modules/esbuild"), esbuild);
  const built = await programs.run(bin, "build");
  programs.expect(
    built.startsWith("0 ") && existsSync(join(app, "dist/404.html")),
    "there are no finished files",
  );

  // An image with a finished app has no esbuild in it.
  rmSync(esbuild);
  const sends = async (opens: Opens): Promise<void> => {
    for (const [path, status, title] of [
      ["/dish/2", 200, "A dish"],
      ["/nowhere", 404, "Not found"],
    ] as const) {
      const page = await opens(path);
      const isRight = page.startsWith(`${status} `) && page.includes(`<title>${title}</title>`);
      programs.expect(isRight, `${path} isn't the page with the title "${title}"`);
    }
  };
  const ended = await programs.during([bin, "start"], sends);
  programs.expect(ended === 0, `a host that stops it gets ${ended}`);
  await programs.during(["server.ts"], async (opens) => {
    await sends(opens);
    const isData = (await opens("/api/dishes")).startsWith("200 [");
    programs.expect(isData, "the app's own server has no data");
  });

  symlinkSync(resolve("node_modules/esbuild"), esbuild);
  await programs.during([bin, "dev", "--port", `${programs.port}`], async (opens) => {
    const page = await opens("/dish/1");
    const [, main = "/none"] = /<script type="module" src="([^"]+)"/.exec(page) ?? [];
    // What hears of a change, and what brings that into a page.
    for (const [path, has] of [
      ["/assets/changes.js", "visibilitychange"],
      [main, "develops"],
    ] as const) {
      const isRight = (await opens(path)).includes(has);
      programs.expect(isRight, `${path} of the page isn't what it should be`);
    }
  });
}
