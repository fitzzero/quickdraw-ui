// The words that somebody writes behind `quickdraw-ui`. docs/develop.md has them, and each of them is a promise.
import { realpathSync } from "node:fs";
import { parseArgs } from "node:util";
import { buildApp } from "#node/build";
import { develop } from "#node/dev";
import { type Esbuild, linesFor } from "#node/esbuild";
import type { Weight } from "#node/finished";
import { endOnSignal, start } from "#node/start";

export interface Asked {
  /** Finds the app's own esbuild, and ends the program when there's none. Only whoever builds something needs it. */
  readonly esbuild: () => Esbuild;
  readonly words: readonly string[];
  /** Where somebody is. */
  readonly folder: string;
  readonly version: string;
}
const HELP = `quickdraw-ui dev [http://localhost:4000]     shows the app, and each change by itself. That address answers what isn't the app's
  --port 3000                                this port and no other
  --host                                     also for a phone in the same network, and behind a proxy
quickdraw-ui build                           makes finished files, in dist/
  --to www                                   in this folder
  --at-most 80                               only when no page needs more KB than that before it works
quickdraw-ui start [http://localhost:4000]   sends the finished files. That address answers what isn't the app's
  --port 3000                                this port, and not the one that PORT says
  --from www                                 out of this folder`;

const OPTIONS = {
  port: { type: "string" },
  host: { type: "boolean" },
  to: { type: "string" },
  from: { type: "string" },
  "at-most": { type: "string" },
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
function sizeOf(word: string | undefined): number | undefined {
  const size = word === undefined ? undefined : Number(word);
  if (size !== undefined && !(size > 0)) {
    throw new Unclear(`"${word}" is no size in KB. One looks like 80`);
  }
  return size;
}
/** All that somebody can say about any of the words. */
interface Said {
  readonly server: URL | undefined;
  readonly port: number | undefined;
  readonly isForAll: boolean;
  readonly to: string | undefined;
  readonly from: string | undefined;
  readonly atMost: number | undefined;
}

const inKb = (size: number): string => `${size.toFixed(1)} KB`;
/** One line for each page, or a single one when all of them are as large. */
function sizesOf(pages: readonly Weight[]): readonly string[] {
  const needs = ({ first, later }: Weight): string =>
    `${inKb(first)}${later > 0 ? `, and ${inKb(later)} come later` : ""}`;
  const [one = "", ...others] = new Set(pages.map(needs));
  const longest = Math.max(...pages.map(({ page }) => page.length));
  return others.length === 0
    ? [`A page needs ${one}.`]
    : pages.map((page) => `${page.page.padEnd(longest)}  ${needs(page)}`);
}
async function build(asked: Asked & Said): Promise<void> {
  const [esbuild, environment] = [asked.esbuild(), process.env];
  const { pages, doubts } = await buildApp({ ...asked, esbuild, environment });
  doubts.forEach((line) => console.warn(line));
  console.log(sizesOf(pages).join("\n"));
}

interface Word {
  /** What it takes: the address of a server, and which of the options. */
  readonly takes: readonly string[];
  /** While it listens, the program doesn't end by itself. */
  readonly does: (asked: Asked & Said) => Promise<void> | void;
}
const WORDS: ReadonlyMap<string, Word> = new Map([
  [
    "dev",
    {
      takes: ["server", "port", "host"],
      does: (asked) => develop({ ...asked, esbuild: asked.esbuild() }),
    },
  ],
  ["build", { takes: ["to", "at-most"], does: build }],
  [
    "start",
    {
      takes: ["server", "port", "from"],
      does: async ({ port = portOf(process.env.PORT || undefined), ...asked }) =>
        endOnSignal(await start({ ...asked, port })),
    },
  ],
  ["help", { takes: [], does: () => console.log(HELP) }],
  ["version", { takes: [], does: ({ version }) => console.log(version) }],
] satisfies readonly (readonly [string, Word])[]);

function partsOf(words: readonly string[]) {
  try {
    return parseArgs({ args: [...words], options: OPTIONS, allowPositionals: true });
  } catch (error) {
    // Node says in a second sentence how one would get around that.
    throw new Unclear((error as Error).message.replace(/\. .*/s, ""));
  }
}
function read(words: readonly string[]): readonly [Word, Said] {
  const { values, positionals } = partsOf(words);
  const { help, version, ...options } = values;
  const [named = "help", server, ...more] = positionals;
  const instead = (help && "help") || (version && "version");
  const word = WORDS.get(instead || named);
  if (word === undefined) {
    throw new Unclear(`"${named}" is none of its words`);
  }
  const all = [...(server === undefined ? [] : ["server"]), ...Object.keys(options)];
  if (!instead && (more.length > 0 || !all.every((one) => word.takes.includes(one)))) {
    throw new Unclear(`"${words.join(" ")}" is more than that takes`);
  }
  const { port, host = false, to, from, "at-most": atMost } = options;
  return [
    word,
    {
      ...{ server: instead ? undefined : serverAt(server), port: portOf(port), isForAll: host },
      ...{ to, from, atMost: sizeOf(atMost) },
    },
  ];
}
/** Does what somebody has asked for, and says with which number the program ends. */
export async function run(asked: Asked): Promise<number> {
  try {
    const [{ does }, said] = read(asked.words);
    await does({ ...asked, ...said, folder: realpathSync(asked.folder) });
    return 0;
  } catch (error) {
    const isUnclear = error instanceof Unclear;
    const lines = isUnclear ? [`${error.message}.\n`, HELP] : linesFor(error, "quickdraw-ui");
    console.error(lines.join("\n"));
    return 1;
  }
}
