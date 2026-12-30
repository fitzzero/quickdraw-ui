// A copy of an app, in an empty folder outside of this repository, and `quickdraw-ui dev` for it. A test changes the copy's code as somebody
// does who develops, and nobody ever finds that in here.
import { type ChildProcess, spawn } from "node:child_process";
import { once } from "node:events";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { expect } from "playwright/test";
import { CHANGES, type Made } from "#web/develop/made";
import { PATIENT } from "./waits";

type Files = Readonly<Record<string, string>>;
/** The app of going.ts, each page in a file of its own. One of them borrows something from the inside of a board, and no app can do that. */
export const GOING: Files = Object.fromEntries(
  readdirSync("browser/going").flatMap((name) => {
    const text = readFileSync(`browser/going/${name}`, "utf8");
    return name === "over.ts" ? [] : [[`src/${name}`, text.replace(/^.*"\.\/over".*\n/m, "")]];
  }),
);

/** Whoever has started it can be gone all of a sudden, and nobody would stop it then. */
const ENDS_WITH_US = `data:text/javascript,const own = process.ppid; setInterval(() => process.ppid === own || process.exit(), 1000).unref()`;

const PROGRAM = "node_modules/@fitzzero/quickdraw-ui/bin/quickdraw-ui.js";

export class Copy {
  readonly folder = realpathSync(mkdtempSync(join(tmpdir(), "quickdraw-develop-")));
  /** Where one opens it. */
  site = "";
  /** All that the program has said. */
  said = "";
  private readonly was = new Map<string, Uint8Array | undefined>();
  private program: ChildProcess | undefined;
  /** The app's own server, when it has one in its folder. */
  private server: ChildProcess | undefined;
  /** The number of the app as it is without any change. */
  private first = "";

  constructor(files: Files) {
    for (const [name, to] of [
      ["@fitzzero/quickdraw-ui", "."],
      ["esbuild", "node_modules/esbuild"],
    ] as const) {
      mkdirSync(dirname(this.at(`node_modules/${name}`)), { recursive: true });
      symlinkSync(resolve(to), this.at(`node_modules/${name}`));
    }
    for (const [file, text] of Object.entries({
      "package.json": `{ "type": "module" }`,
      ...files,
    })) {
      this.put(file, text);
    }
  }
  private at(file: string): string {
    return join(this.folder, file);
  }
  private put(file: string, text: string | Uint8Array): void {
    mkdirSync(dirname(this.at(file)), { recursive: true });
    writeFileSync(this.at(file), text);
  }
  /** Runs a file in the app's folder, and hears all that it says. */
  private run(file: string, ...words: readonly string[]): ChildProcess {
    const all = ["--import", ENDS_WITH_US, this.at(file), ...words];
    const program = spawn(process.execPath, all, { cwd: this.folder });
    program.stdout.on("data", (data: Buffer) => (this.said += String(data)));
    program.stderr.on("data", (data: Buffer) => (this.said += String(data)));
    return program;
  }
  /** Comes back once it runs. When it runs already, it ends first, and has the same address afterwards. */
  async start(...words: readonly string[]): Promise<void> {
    await this.stop();
    const port = this.site === "" ? "0" : new URL(this.site).port;
    const before = this.said.length;
    const program = this.run(PROGRAM, "dev", ...words, "--port", port);
    this.program = program;
    // It says where one opens it, or why it doesn't run.
    const says = (): string => this.said.slice(before);
    await expect
      .poll(() => program.exitCode !== null || says().includes("http://"), PATIENT)
      .toBe(true);
    const [site] = /http:\/\/localhost:\d+/.exec(says()) ?? [];
    if (site === undefined) {
      throw new Error(`The program ends before it has begun: ${says()}`);
    }
    this.site = site;
    this.first ||= (await this.made()).id;
  }
  async stop(): Promise<void> {
    const { program } = this;
    this.program = undefined;
    if (program?.exitCode === null) {
      const gone = once(program, "exit");
      program.kill();
      await gone;
    }
  }
  async end(): Promise<void> {
    await this.stop();
    this.server?.kill();
    rmSync(this.folder, { recursive: true, force: true });
  }
  /** Starts the server that lies in the app's folder, or starts it again, and comes back once it answers at this address. */
  async serve(file: string, address: string): Promise<void> {
    const { server } = this;
    if (server) {
      const gone = once(server, "exit");
      server.kill();
      await gone;
    }
    this.server = this.run(file);
    const asks = async (): Promise<number> => (await fetch(address)).status;
    await expect.poll(() => asks().catch(() => 0), PATIENT).toBe(200);
  }
  /** Makes finished files, and comes back with what the program says about them. */
  async build(): Promise<string> {
    const before = this.said.length;
    const [ended] = (await once(this.run(PROGRAM, "build"), "close")) as readonly unknown[];
    const said = this.said.slice(before);
    if (ended !== 0) {
      throw new Error(`The program ends with ${String(ended)}: ${said}`);
    }
    return said;
  }
  /** What a page would hear by now. */
  async made(): Promise<Made> {
    return (await (await fetch(`${this.site}${CHANGES}?after=`)).json()) as Made;
  }

  // --- somebody writes

  read(file: string): string {
    return readFileSync(this.at(file), "utf8");
  }
  /** Puts this into a file, which can also be a new one. */
  write(file: string, text: string | Uint8Array): void {
    if (!this.was.has(file)) {
      this.was.set(file, existsSync(this.at(file)) ? readFileSync(this.at(file)) : undefined);
    }
    this.put(file, text);
  }
  private with(file: string, from: string, to: string): string {
    const text = this.read(file);
    if (!text.includes(from)) {
      throw new Error(`${file} doesn't say ${from}`);
    }
    return text.replace(from, () => to);
  }
  save(file: string, from: string, to: string): void {
    this.write(file, this.with(file, from, to));
  }
  /** Most editors empty a file, and then they write it. On a busy computer, that's a moment later. */
  saveSlowly(file: string, from: string, to: string): void {
    const text = this.with(file, from, to);
    this.write(file, "");
    // A tenth of a second in which nothing else has its turn here, or it could take much longer.
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
    this.write(file, text);
  }
  /** Takes all of that back, and waits until the program knows. */
  async takeBack(): Promise<void> {
    for (const [file, text] of this.was) {
      if (text === undefined) {
        rmSync(this.at(file));
      } else {
        this.put(file, text);
      }
    }
    this.was.clear();
    await expect.poll(async () => (await this.made()).id, PATIENT).toBe(this.first);
  }
}
