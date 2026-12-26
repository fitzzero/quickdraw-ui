// A folder to run in, and the two readers that ask nobody.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Round } from "../calls";
import { type Reader, READERS } from "../readers";
import { NORMAL, type Options } from "../runner";

export const sleep = (time: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, time);
  });

/** Runs something in a folder that is gone afterwards. */
export async function inFolder<T>(act: (folder: string) => Promise<T>): Promise<T> {
  const folder = mkdtempSync(join(tmpdir(), "glance-check-"));
  try {
    return await act(folder);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

/** What the runner would print. */
export const printed: string[] = [];

/** Nobody has to be asked, so a run that takes longer than this never ends. */
const TIME = { last: 15_000, end: 20_000 };

export const options = (home: string, round: Round, readers: readonly Reader[]): Options => ({
  ...{ home, round, readers, atOnce: 4, ...NORMAL, ...TIME },
  say: (text) => {
    printed.push(text);
  },
});

/** One knows every answer, the other one never says a word. */
export const [knows, silent] = READERS.filter(({ family }) => family === "made-up") as [
  Reader,
  Reader,
];
