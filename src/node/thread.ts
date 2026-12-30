// Runs the code of an app once, in a thread of its own, and hears what it says about itself. When something is wrong in there, this finds
// the place in the app's own files.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { inspect } from "node:util";
import { isNativeError } from "node:util/types";
import { Worker } from "node:worker_threads";

/** So long it may take, in milliseconds. */
const PATIENCE = 10_000;
/** It begins with this one, so that a mistake says its place in the files that somebody has written. */
const BEGIN = `process.setSourceMapsEnabled(true);
const { parentPort, workerData } = require("node:worker_threads");
import(workerData).then(
  ({ said }) => parentPort.postMessage({ said }),
  (wrong) => {
    try {
      parentPort.postMessage({ wrong });
    } catch {
      // Somebody can also throw a function, and that can't come over.
      parentPort.postMessage({ wrong: String(wrong) });
    }
  },
);`;

/**
 * What the first of these files hands out as `said`. As soon as that is there, the thread ends, with every line to a server that it has
 * opened. It throws whatever that code throws.
 */
export async function heardFrom<Said>(files: ReadonlyMap<string, Uint8Array>): Promise<Said> {
  // On the disk, or Node would write all of the code into the console beside each mistake.
  const own = mkdtempSync(join(tmpdir(), "quickdraw-ui-"));
  files.forEach((code, name) => writeFileSync(join(own, name), code));
  const [first = ""] = files.keys();
  const thread = new Worker(BEGIN, {
    ...{ eval: true, workerData: pathToFileURL(join(own, first)).href },
    // What the app writes into the console is about a page that nobody sees.
    ...{ stdout: true, stderr: true },
  });
  let timer: NodeJS.Timeout | undefined;
  try {
    return await new Promise((then, fail) => {
      thread.once("message", (heard: { readonly said: Said } | { readonly wrong: unknown }) =>
        "said" in heard ? then(heard.said) : fail(heard.wrong),
      );
      thread.once("error", fail);
      thread.once("exit", () => fail(new Error("it waits for something that never comes")));
      timer = setTimeout(fail, PATIENCE, new Error("it never comes to an end"));
    });
  } finally {
    clearTimeout(timer);
    await thread.terminate();
    rmSync(own, { recursive: true, force: true });
  }
}

/** What is wrong, in the words of whoever has found it. */
export interface Wrong {
  readonly message: string;
  /** Where that is in the app's own code. A package can have found it, and then it's whoever has called that. */
  readonly file: string | undefined;
  readonly line: number | undefined;
}
export function wrongIn(folder: string, error: unknown): Wrong {
  // Somebody can also throw what is no error, such as a word.
  const says = (): string => (typeof error === "string" ? error : inspect(error));
  const { message, stack = "" } = isNativeError(error) ? error : { message: says() };
  const places = [...stack.matchAll(/\(?((?:file:\/\/)?\/?[^\s()]+):(\d+):\d+\)?$/gm)];
  const own = places.flatMap(([, path = "", line]) => {
    const file = relative(folder, path.startsWith("file:") ? fileURLToPath(path) : path);
    // Node has files of its own in there, and what asks the app is one of ours. Neither is a file of the app.
    const isOwn = !/^(?:\.\.|[\w-]+:)|node_modules/.test(file);
    return isOwn ? [{ file: file.replaceAll("\\", "/"), line: Number(line) }] : [];
  });
  return { ...{ message, file: undefined, line: undefined }, ...own[0] };
}
