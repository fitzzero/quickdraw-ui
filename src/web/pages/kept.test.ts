import { afterEach, expect, it, vi } from "vitest";
import { type Kept, keepAt, keptNow, newKept, triesNow } from "#web/pages/kept";

const HERE = "https://app.test/week";
/** A browser that takes everything, or nothing. It copies what it keeps, as they do. */
function browser(
  state: unknown = null,
  takes = true,
): { state: unknown; readonly calls: string[] } {
  const calls: string[] = [];
  const all = { state, calls, location: { href: HERE } };
  const write =
    (name: string) =>
    (next: unknown, _: string, href: string): void => {
      calls.push(name);
      if (takes) {
        [all.state, all.location.href] = [structuredClone(next), href];
      }
    };
  vi.stubGlobal("location", all.location);
  vi.stubGlobal("history", {
    get state() {
      return all.state;
    },
    ...{ pushState: write("push"), replaceState: write("replace") },
  });
  return all;
}
const kept: Kept = { id: "1", from: "/", out: 2 };
afterEach(() => vi.unstubAllGlobals());

it("only takes what looks like ours, whichever version of the app has written it", () => {
  for (const one of [
    ...[undefined, null, 5, "word", [], {}, { out: 1 }, { ...kept, id: 5 }, { id: "1" }],
    ...[0, -1, 1.5, "2", Number.NaN, Number.POSITIVE_INFINITY].map((out) => ({ ...kept, out })),
    ...[null, 5, {}].map((from) => ({ ...kept, from })),
  ]) {
    browser({ "quickdraw-page": one });
    expect(keptNow()).toBeUndefined();
  }
  for (const state of [undefined, null, 5, "word", []]) {
    browser(state);
    expect(keptNow()).toBeUndefined();
  }
  // A later version can know more than this one.
  browser({ "quickdraw-page": { ...kept, more: true }, other: 1 });
  expect(keptNow()).toEqual(kept);
  browser({ "quickdraw-page": { id: "1", from: undefined, out: 1 } });
  expect(keptNow()).toMatchObject({ id: "1", out: 1 });
});
it("leaves alone what others keep with the page that is there, and takes nothing of it to another one", () => {
  const all = browser({ over: true });
  expect(keepAt(HERE, kept)).toBe(true);
  expect(all.state).toEqual({ over: true, "quickdraw-page": kept });
  for (const [coming, name] of [
    ["replaces", "replace"],
    ["goes", "push"],
  ] as const) {
    all.state = { over: true };
    expect(keepAt("https://app.test/", newKept(), coming)).toBe(true);
    expect(all.calls.at(-1)).toBe(name);
    expect(Object.keys(all.state as object)).toEqual(["quickdraw-page"]);
  }
});
it("says when a browser has had enough, and counts how often a page has loaded itself", () => {
  browser(null, false);
  expect(keepAt(HERE, kept)).toBe(false);
  expect(triesNow()).toBe(0);
  browser();
  keepAt(HERE, { ...kept, tries: 3 });
  expect(triesNow()).toBe(3);
  // Whoever goes on from what stands there doesn't take that number along.
  expect(keptNow()).toEqual(kept);
});
