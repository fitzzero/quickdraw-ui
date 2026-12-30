// The words that somebody writes behind `quickdraw-ui`. docs/develop.md has them, and each of them is a promise.
import { realpathSync } from "node:fs";
import { parseArgs } from "node:util";
import { buildApp } from "#node/build";
import { develop } from "#node/dev";
import { type Esbuild, linesFor } from "#node/esbuild";
import type { Weight } from "#node/finished";

export interface Asked {
  readonly esbuild: Esbuild;
  readonly words: readonly string[];
  /** Where somebody is. */
  readonly folder: string;
  readonly version: string;
}
const HELP = `quickdraw-ui dev [http://localhost:4000]   shows the app, and each change by itself. That address answers what isn't the app's
  --port 3000                              this port and no other
  --host                                   also for a phone in the same network, and behind a proxy
quickdraw-ui build                         makes finished files, in dist/`;

const OPTIONS = {
  port: { type: "string" },
  host: { type: "boolean" },
  help: { type: "boolean", short: "h" },
  version: { type: "boolean", short: "v" },
} as const;

/** What somebody has written can't be meant. */
class Unclear extends Error {}

/** The app's own server. */
function serverAt(word: string | undefined): URL | undefined {
  if (word === undefined) {
    return undefined;
  }
  const address = URL.canParse(word) ? new URL(word) : undefined;
  if (address?.protocol !== "http:" || address.href !== `${address.origin}/`) {
    throw new Unclear(`"${word}" is no address of a server. One looks like http://localhost:4000`);
  }
  return address;
}
function portOf(word: string | undefined): number | undefined {
  const port = word === undefined ? undefined : Number(word);
  if (port !== undefined && !(/^\d+$/.test(word ?? "") && port < 65_536)) {
    throw new Unclear(`"${word}" is no port. One looks like 3000`);
  }
  return port;
}
interface Said {
  readonly word: string | undefined;
  readonly server: URL | undefined;
  readonly port: number | undefined;
  readonly isForAll: boolean;
}
function read(words: readonly string[]): Said {
  try {
    const { values, positionals } = parseArgs({
      ...{ args: [...words], options: OPTIONS, allowPositionals: true },
    });
    const { help, version, port, host = false } = values;
    const [word, server, ...more] = positionals;
    const isDevelop = word === "dev";
    const tooMuch = isDevelop ? more : [server, ...more].filter((one) => one !== undefined);
    if (tooMuch.length > 0 || (!isDevelop && (port !== undefined || host))) {
      throw new Unclear(`"${words.join(" ")}" is more than that takes`);
    }
    const instead = (help && "help") || (version && "version") || word;
    return { word: instead, server: serverAt(server), port: portOf(port), isForAll: host };
  } catch (error) {
    // Node says in a second sentence how one would get around that.
    const { message } = error as Error;
    throw error instanceof Unclear ? error : new Unclear(message.replace(/\. .*/s, ""));
  }
}

const inKb = (size: number): string => `${size.toFixed(1)} KB`;
/** One line for each page, or a single one when all of them are as large. */
function sizesOf(pages: readonly Weight[]): readonly string[] {
  const sizeOf = ({ first, later }: Weight): string =>
    `${inKb(first)}${later > 0 ? `, and ${inKb(later)} come later` : ""}`;
  const [one = "", ...others] = new Set(pages.map(sizeOf));
  const longest = Math.max(...pages.map(({ page }) => page.length));
  return others.length === 0
    ? [`A page needs ${one}.`]
    : pages.map((page) => `${page.page.padEnd(longest)}  ${sizeOf(page)}`);
}
async function build({ esbuild, folder }: Asked): Promise<void> {
  const { pages, doubts } = await buildApp({ esbuild, folder, environment: process.env });
  doubts.forEach((line) => console.warn(line));
  console.log(sizesOf(pages).join("\n"));
}

/** Does what somebody has asked for, and says with which number the program ends. While it listens, it doesn't end by itself. */
export async function run(asked: Asked): Promise<number> {
  const folder = realpathSync(asked.folder);
  try {
    const said = read(asked.words);
    if (said.word === "version") {
      console.log(asked.version);
      return 0;
    }
    if (said.word === "dev") {
      await develop({ ...asked, ...said, folder });
      return 0;
    }
    if (said.word === "build") {
      await build({ ...asked, folder });
      return 0;
    }
    if (said.word === undefined || said.word === "help") {
      console.log(HELP);
      return 0;
    }
    throw new Unclear(`"${said.word}" is none of its words`);
  } catch (error) {
    const isUnclear = error instanceof Unclear;
    const lines = isUnclear ? [`${error.message}.\n`, HELP] : linesFor(error, "quickdraw-ui");
    console.error(lines.join("\n"));
    return 1;
  }
}
