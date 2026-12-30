// What an app says about itself: which addresses it has, and which color lies around its pages. Only its own code knows that, so it runs
// here once, in a thread of its own. That one ends as soon as it has said it, with every line to a server that the app has opened.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Worker } from "node:worker_threads";
import { type Esbuild, OPTIONS, type Values } from "#node/esbuild";
import type { Ground } from "#node/html";

/** What an app says. */
export interface Said {
  /** The paths of its pages, such as "/dish/[id]". Where two fit, the one that says more comes first. */
  readonly paths: readonly string[];
  /** Nothing, when only a browser knows which look it wears. */
  readonly ground: Ground | undefined;
}
/** So long an app may take to say it, in milliseconds. */
const PATIENCE = 10_000;
/** A mistake in the app's own code, where it is. It looks like one of esbuild's. */
export class Mistake extends Error {
  readonly errors: readonly unknown[];
  constructor(text: string, file: string, line: number) {
    super(text);
    this.errors = [{ text, location: { file, line } }];
  }
}

/** This package, as this very program has it: src/ or dist/. */
const HOME = resolve(import.meta.dirname, "..");
/** Nobody has written this file, so no mistake is in there. */
const ASKS = "quickdraw-ui:asks";
const asks = (app: string): string => `
import { parentPort } from "node:worker_threads";
import { app } from ${JSON.stringify(`./${app}`)};
import { saidBy } from ${JSON.stringify(join(HOME, "web/pages/pages"))};
import { inDark, inLight } from ${JSON.stringify(join(HOME, "skin/skin"))};
const said = saidBy.get(app);
if (!said) throw new Error("there is no \`export const app = pages(...)\` in it");
const { ways, options: { skin, start } } = said;
const here = { path: "/", from: undefined, wide: 0, goingTo: undefined };
let ground;
try {
  const own = typeof skin === "function" ? skin({ ...start?.(), here }) : skin;
  const colorOf = ({ paper }) => "#" + (paper.ground >>> 8).toString(16).padStart(6, "0");
  ground = [inLight(own), inDark(own)].map(colorOf);
} catch {}
parentPort.postMessage({ paths: ways.map(({ path }) => path), ground });
`;
/** It begins with this one, so that a mistake says its place in the app's own files. */
const BEGIN = `process.setSourceMapsEnabled(true);
import(require("node:worker_threads").workerData);`;

/** What only a browser has. Without a file for it, newer versions of Node have an empty `localStorage`. */
const ONLY_THERE =
  /\b(?:document|window|location|history|matchMedia|(?:local|session)Storage|HTMLElement|customElements|requestAnimationFrame) is not defined|'(?:get|set|remove)Item'/;
/** What is wrong, and where in the app's own code. A package can have found it, and then it's whoever has called that. */
function mistakeOf(error: unknown, folder: string): unknown {
  const { message, stack = "" } = error as Error;
  const places = [...stack.matchAll(/\(?((?:file:\/\/)?\/?[^\s()]+):(\d+):\d+\)?$/gm)];
  const own = places.flatMap(([, path = "", line]) => {
    const file = relative(folder, path.startsWith("file:") ? fileURLToPath(path) : path);
    // Node has files of its own in there, and what asks for `app` is one of ours. Neither is a file of the app.
    const isOwn = !/^(?:\.\.|[\w-]+:)|node_modules/.test(file);
    return isOwn ? [[file, Number(line)] as const] : [];
  });
  const [file, line] = own[0] ?? [];
  const why = ONLY_THERE.test(message)
    ? `${message}. This file also runs without a browser, so that belongs into src/main.ts`
    : message;
  return file === undefined || line === undefined
    ? new Error(why)
    : new Mistake(why, file.replaceAll("\\", "/"), line);
}

/** Runs this code once, in a thread of its own, and hears what it says. */
async function heard<T>(
  esbuild: Esbuild,
  folder: string,
  contents: string,
  define: Values,
): Promise<T> {
  const { outputFiles } = await esbuild.build({
    ...{ ...OPTIONS, define, absWorkingDir: folder, outdir: "said", external: ["node:*"] },
    ...{
      sourcemap: "inline",
      sourcesContent: false,
      sourceRoot: pathToFileURL(join(folder, "said/")).href,
    },
    stdin: { contents, resolveDir: folder, sourcefile: ASKS, loader: "js" },
    plugins: [
      {
        // The code of a page comes only when somebody goes there, so nobody needs it for this.
        name: "nothing that comes later",
        setup: ({ onResolve }) =>
          onResolve({ filter: /./ }, ({ kind, path }) =>
            kind === "dynamic-import" ? { path, external: true } : undefined,
          ),
      },
    ],
  });
  // In a file, or Node would write all of the code into the console beside each mistake.
  const own = mkdtempSync(join(tmpdir(), "quickdraw-ui-"));
  const file = join(own, "app.mjs");
  writeFileSync(file, outputFiles.find(({ path }) => path.endsWith(".js"))?.contents ?? "");
  const thread = new Worker(BEGIN, {
    ...{ eval: true, workerData: pathToFileURL(file).href },
    // What the app writes into the console is about a page that nobody sees.
    ...{ stdout: true, stderr: true },
  });
  let timer: NodeJS.Timeout | undefined;
  try {
    return await new Promise<T>((then, fail) => {
      thread.once("message", then);
      thread.once("error", (error) => fail(mistakeOf(error, folder)));
      thread.once("exit", () => fail(new Error("it waits for something that never comes")));
      timer = setTimeout(fail, PATIENCE, new Error("it never comes to an end"));
    });
  } finally {
    clearTimeout(timer);
    await thread.terminate();
    rmSync(own, { recursive: true, force: true });
  }
}
/** Which pages the app in this file has. It throws when there's a mistake in what runs before anybody goes to one. */
export const saidIn = (
  esbuild: Esbuild,
  folder: string,
  app: string,
  define: Values,
): Promise<Said> => heard<Said>(esbuild, folder, asks(app), define);
