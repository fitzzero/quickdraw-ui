import { afterEach, expect, it, vi } from "vitest";
import {
  historyUrlOf,
  type Kept,
  keepAt,
  keptNow,
  newKept,
  relativeOf,
  triesNow,
} from "#web/pages/kept";

const HERE = "https://app.test/week";
/** A browser that takes everything, or nothing. It copies what it keeps, as they do. */
function browser(
  state: unknown = null,
  takes = true,
): { state: unknown; readonly calls: string[]; readonly urls: string[] } {
  const calls: string[] = [];
  const urls: string[] = [];
  const all = { state, calls, urls, location: { href: HERE } };
  const write =
    (name: string) =>
    (next: unknown, _: string, href: string): void => {
      calls.push(name);
      urls.push(href);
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
    ...[1.5, "2", null, {}, Number.NaN, Number.POSITIVE_INFINITY].map((spot) => ({
      ...kept,
      spot,
    })),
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
  expect("spot" in (keptNow() as object)).toBe(false);
  browser({ "quickdraw-page": { ...kept, spot: 3 } });
  expect(keptNow()).toEqual({ ...kept, spot: 3 });
  browser({ "quickdraw-page": { id: "1", from: undefined, out: 1 } });
  expect(keptNow()).toMatchObject({ id: "1", out: 1 });
});
it("leaves alone what others keep with the page that is there, and takes nothing of it to another one", () => {
  const all = browser({ over: true });
  expect(keepAt(HERE, kept)).toBe(true);
  expect(all.state).toEqual({ over: true, "quickdraw-page": kept });
  expect(all.urls).toEqual(["/week"]);
  for (const [coming, name] of [
    ["replaces", "replace"],
    ["goes", "push"],
  ] as const) {
    all.state = { over: true };
    expect(keepAt("https://app.test/", newKept(), coming)).toBe(true);
    expect(all.calls.at(-1)).toBe(name);
    expect(all.urls.at(-1)).toBe("/");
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
it("writes relative history URLs when the document carries credentials or double-slash paths", () => {
  expect(relativeOf("http://ada:secret@app.test/dish/2?a=1#top")).toBe("/dish/2?a=1#top");
  expect(relativeOf("http://ada:secret@app.test//x/elsewhere.test?q=1")).toBe(
    "//x/elsewhere.test?q=1",
  );
  expect(relativeOf("//x/elsewhere.test")).toBe("//x/elsewhere.test");
  expect(historyUrlOf("//x/elsewhere.test")).toBe("/.//x/elsewhere.test");
  expect(historyUrlOf("/week")).toBe("/week");

  let state: unknown = null;
  const written: string[] = [];
  const doc = { href: "http://app.test/", pathname: "/", search: "", hash: "" };
  const update = (next: unknown, _: string, url: string): void => {
    written.push(url);
    // Mimic a credentialed document that rejects absolute URLs and scheme-relative `//host` URLs.
    if (/^[a-z]+:\/\//i.test(url) || url.startsWith("//")) {
      throw new Error("SecurityError");
    }
    const parsed = new URL(url, "http://app.test/");
    doc.href = parsed.href;
    doc.pathname = parsed.pathname;
    doc.search = parsed.search;
    doc.hash = parsed.hash;
    state = structuredClone(next);
  };
  vi.stubGlobal("location", doc);
  vi.stubGlobal("history", {
    get state() {
      return state;
    },
    pushState: update,
    replaceState: update,
  });

  expect(keepAt("http://ada:secret@app.test/dish/2?from=1#s", kept, "goes")).toBe(true);
  expect(written.at(-1)).toBe("/dish/2?from=1#s");
  expect(keepAt("http://ada:secret@app.test//x/elsewhere.test", kept, "is there")).toBe(true);
  expect(written.at(-1)).toBe("/.//x/elsewhere.test");
  expect(doc.pathname).toBe("//x/elsewhere.test");
});
