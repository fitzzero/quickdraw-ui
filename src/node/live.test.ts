import { mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import { isHalfWritten, Live } from "#node/live";

/** An app of two files. Each build reads the first one, then somebody lets it go on, and it reads the other one. */
function newApp() {
  const files = new Map([
    ["a", "1"],
    ["b", "1"],
  ]);
  const goes: (() => void)[] = [];
  const make = vi.fn(async () => {
    const a = files.get("a");
    await new Promise<void>((then) => {
      goes.push(then);
    });
    const all = `${a}${files.get("b")}`;
    if (all.includes("!")) {
      throw new Error("a wrong sign");
    }
    return all;
  });
  const live = new Live({
    make,
    whyOf: (error, saved) => `${saved}: ${(error as Error).message}`,
    isHalf: (file) => files.get(file) === "",
  });
  /** Somebody saves this. */
  const save = (file: string, text: string): void => {
    files.set(file, text);
    live.save(file);
  };
  /** Lets each build go on that has begun, until this is there. */
  const whole = async (all: Promise<unknown>): Promise<void> => {
    const letGo = setInterval(() => goes.splice(0).forEach((then) => then()), 1);
    await all.finally(() => clearInterval(letGo));
  };
  const begun = (times: number): Promise<void> =>
    vi.waitFor(() => expect(make).toHaveBeenCalledTimes(times));
  return { live, make, goes, save, whole, begun };
}
const never = new AbortController().signal;

it("whoever loads the page in the moment in which a file is half there waits, and gets all of it", async () => {
  const { live, save, whole, make } = newApp();
  await whole(live.now());
  expect([live.last, live.mistake]).toEqual(["11", undefined]);
  // An editor empties the file, and writes it a bit later.
  save("a", "");
  const loads = [live.now().then(() => live.last), live.now().then(() => live.last)];
  await new Promise((then) => {
    setTimeout(then, 30);
  });
  loads.push(live.now().then(() => live.last));
  expect(make).toHaveBeenCalledTimes(1);
  save("a", "2");
  await whole(Promise.all(loads));
  expect(await Promise.all(loads)).toEqual(["21", "21", "21"]);
});
it("nobody ever gets a build that somebody has saved something into", async () => {
  const { live, goes, save, whole, begun } = newApp();
  await whole(live.now());
  save("a", "2");
  const load = live.now().then(() => live.last);
  const heard = live.next(10_000, never).then(() => live.last);
  await begun(2);
  // git changes both, and this build has only seen the first one of them.
  save("b", "2");
  save("a", "3");
  goes.splice(0).forEach((then) => then());
  await begun(3);
  expect(live.last).toBe("11");
  await whole(load);
  expect([await load, await heard]).toEqual(["32", "32"]);
});
it("with a mistake, the last one that went well is still there, until it's right again", async () => {
  const { live, save, whole } = newApp();
  await whole(live.now());
  save("a", "!");
  await whole(live.now());
  expect([live.last, live.mistake]).toEqual(["11", "a: a wrong sign"]);
  // The mistake can be in either of them by now.
  save("b", "2");
  await whole(live.now());
  expect([live.last, live.mistake]).toEqual(["11", "a, b: a wrong sign"]);
  save("a", "2");
  await whole(live.now());
  expect([live.last, live.mistake, live.saved]).toEqual(["22", undefined, "a, b"]);
  save("b", "3");
  await whole(live.now());
  expect([live.last, live.saved]).toEqual(["23", "b"]);
});
it("whoever waits for the next one hears of it, or nothing after a while, or they go", async () => {
  const { live, save, whole } = newApp();
  await whole(live.now());
  const next = live.next(10_000, never);
  expect(live.isOpen).toBe(true);
  save("a", "2");
  await whole(live.now());
  await next;
  expect(live.isOpen).toBe(false);
  await live.next(1, never);
  const over = new AbortController();
  const gone = live.next(10_000, over.signal);
  over.abort();
  await gone;
  // That one was gone before it has even waited.
  await live.next(10_000, over.signal);
  expect(live.isOpen).toBe(false);
});
it("a file that somebody has just emptied is half there for a second, and nothing else is", () => {
  const folder = mkdtempSync(join(tmpdir(), "half-"));
  try {
    const file = join(folder, "a.ts");
    writeFileSync(file, "");
    expect(isHalfWritten(file)).toBe(true);
    const before = Date.now() / 1000 - 2;
    utimesSync(file, before, before);
    expect(isHalfWritten(file)).toBe(false);
    writeFileSync(file, "1");
    expect(isHalfWritten(file)).toBe(false);
    expect([isHalfWritten(folder), isHalfWritten(join(folder, "gone.ts"))]).toEqual([false, false]);
  } finally {
    rmSync(folder, { recursive: true });
  }
});
