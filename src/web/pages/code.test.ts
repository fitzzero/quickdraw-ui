import { afterEach, expect, it, vi } from "vitest";
import { codeFor, codeOf, type Entry, isMissing, load, type Wish } from "#web/pages/code";
import { leaves, stays } from "#web/pages/leaves";
import type { Loose } from "#web/pages/visit";

const page = { tab: "Soup" } as Loose;
const GONE = new TypeError("Importing a module script failed.");
const SITE = "https://app.test";
/** A tab at "/week", and a server that gives one number for each time that somebody asks. Without any more of them, it's away. */
function tab(answers: readonly number[]): {
  readonly loads: readonly string[];
  readonly asked: readonly string[];
} {
  vi.useFakeTimers();
  const [loads, asked]: [string[], string[]] = [[], []];
  const left = [...answers];
  const at = Date.now();
  const all = { state: null as unknown, href: `${SITE}/week` };
  const says = (how: string) => (): unknown =>
    loads.push(`${how} after ${(Date.now() - at) / 1000}s`);
  vi.stubGlobal("location", {
    ...{ href: all.href, origin: SITE },
    ...{ reload: says("reload"), assign: says("assign"), replace: says("replace") },
  });
  vi.stubGlobal("history", {
    get state() {
      return all.state;
    },
    replaceState: (next: unknown) => {
      all.state = structuredClone(next);
    },
  });
  const scripts = [`${SITE}/main.js`, "", "https://others.test/count.js"];
  vi.stubGlobal("document", { scripts: scripts.map((src) => ({ src })) });
  // What the browser knows of all that this page has asked for.
  const entries = [
    ...[
      ["script", "/main.js"],
      ["script", "/dish-1a2b.js"],
      ["link", "/theme.css"],
    ],
    ...[
      ["fetch", "/api/dish/2"],
      ["img", "/ink.png"],
      ["script", "https://others.test/more.js"],
    ],
  ].map(([initiatorType, name = ""]) => ({ initiatorType, name: new URL(name, SITE).href }));
  vi.stubGlobal("performance", {
    getEntriesByType: (type: string) => (type === "resource" ? entries : []),
  });
  vi.stubGlobal("fetch", async (href: string, { cache }: RequestInit) => {
    asked.push(`${href.replace(SITE, "")} ${cache}`);
    const status = /\.(?:js|css)$/.test(href) ? 200 : left.shift();
    if (status === undefined) {
      throw new TypeError("Failed to fetch");
    }
    return { status, text: async () => "" };
  });
  return { loads, asked };
}
const wishFor = (href: string, coming: Wish["coming"], isWanted = (): boolean => true): Wish => ({
  ...{ href: SITE + href, coming, isWanted, waits: vi.fn() },
});
afterEach(() => {
  stays();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("asks for the code of a page once, and once more when it hasn't come", async () => {
  let [asked, isGone] = [0, true];
  const entry: Entry = async () => {
    asked += 1;
    if (isGone) {
      throw GONE;
    }
    return { default: page };
  };
  await expect(codeOf(entry)).rejects.toThrow("Importing");
  isGone = false;
  const [one, other] = [codeOf(entry), codeOf(entry)];
  expect(await Promise.all([one, other])).toEqual([page, page]);
  expect(asked).toBe(2);
  // Without a promise in between, the next page is there before a press is over.
  expect(codeOf(entry)).toBe(page);
  expect(codeOf(page)).toBe(page);
});
it("says what is wrong with a file that has no page, and doesn't take that for one that is gone", async () => {
  const entry = (async () => ({ week: page })) as unknown as Entry;
  const error = await Promise.resolve(codeOf(entry)).catch((why: unknown) => why);
  expect(String(error)).toContain("export default");
  expect(isMissing(error)).toBe(false);
});
it("knows a file that is gone by what browsers and bundlers say, and leaves a mistake alone", () => {
  const chunk = Object.assign(new Error("Loading chunk 5 failed."), { name: "ChunkLoadError" });
  const gone = [
    new TypeError("Failed to fetch dynamically imported module: https://a.test/dish-1a2b.js"),
    new TypeError("error loading dynamically imported module: https://a.test/dish-1a2b.js"),
    GONE,
    new TypeError(
      "'text/html' is not a valid JavaScript MIME type for module script 'https://a.test/dish-1a2b.js'.",
    ),
    chunk,
    new Error("Unable to preload CSS for /assets/dish-1a2b.css"),
  ];
  const mistakes = [
    new TypeError("Cannot read properties of undefined (reading 'name')"),
    new TypeError("Failed to fetch"),
    new SyntaxError("The requested module './dish.js' does not provide an export named 'Dish'"),
    new SyntaxError("Importing binding name 'Dish' is not found."),
    new Error("There is no important thing"),
  ];
  expect(gone.map(isMissing)).not.toContain(false);
  expect(mistakes.map(isMissing)).not.toContain(true);
});
it("loads a page for real once a server answers, and asks for its files past the cache before that", async () => {
  // It's away, somebody in front of it says so, it has too much to do, and then it's back.
  const { loads, asked } = tab([503, 502, 429, 200]);
  const wish = wishFor("/dish/2", "goes");
  void load(wish);
  await vi.advanceTimersByTimeAsync(5900);
  expect([loads, wish.waits]).toEqual([[], expect.anything()]);
  expect(wish.waits).toHaveBeenLastCalledWith(true);
  await vi.advanceTimersByTimeAsync(200);
  expect(loads).toEqual(["assign after 6s"]);
  // The browser may have kept that one of them isn't there. Nobody asks for data, or for what is another site's.
  const files = ["/main.js reload", "/dish-1a2b.js reload", "/theme.css reload"];
  expect(asked).toEqual([...Array.from({ length: 4 }, () => "/dish/2 reload"), ...files]);
  // Whoever is still here after that has said to their browser that they stay.
  await vi.advanceTimersByTimeAsync(2000);
  expect(wish.waits).toHaveBeenLastCalledWith(false);
});
it("whatever a server says about an address counts, also that it's gone, or that somebody has to sign in", async () => {
  // Where a server sends somebody elsewhere, a script only sees 0.
  for (const status of [200, 404, 401, 403, 0]) {
    const { loads } = tab([status]);
    void load(wishFor("/dish/2", "replaces"));
    await vi.advanceTimersByTimeAsync(0);
    expect(loads).toEqual(["replace after 0s"]);
  }
});
it("whoever is there already gets the address where they are by then", async () => {
  const { loads } = tab([200, 200]);
  void load(wishFor("/week?at=2", "is there"));
  void load(wishFor("/week", "goes"));
  await vi.advanceTimersByTimeAsync(0);
  expect(loads).toEqual(["reload after 0s", "reload after 0s"]);
});
it("nothing is loaded for whoever wants something else by then", async () => {
  const { loads } = tab([503, 200]);
  let isWanted = true;
  void load(wishFor("/dish/2", "goes", () => isWanted));
  await vi.advanceTimersByTimeAsync(1000);
  isWanted = false;
  await vi.advanceTimersByTimeAsync(60_000);
  expect(loads).toEqual([]);
});
it("nobody who is on their way to another page is held up by this one", async () => {
  const { loads, asked } = tab([200, 200, 200]);
  // A browser follows a link of its own, and Firefox stops the code of this page for that.
  leaves();
  void codeFor(wishFor("/week", "is there"), Promise.reject(GONE), true);
  await vi.advanceTimersByTimeAsync(29_000);
  expect([loads, asked]).toEqual([[], []]);
  // They are still here, so they have stayed.
  await vi.advanceTimersByTimeAsync(10_000);
  expect(loads).toEqual(["reload after 30s"]);
  // It can also be that they go while this one looks what is there.
  void load(wishFor("/dish/2", "goes"));
  leaves();
  await vi.advanceTimersByTimeAsync(29_000);
  expect(loads).toHaveLength(1);
  await vi.advanceTimersByTimeAsync(2000);
  expect(loads).toHaveLength(2);
  // A page can ask then whether they really want to go. Whoever stays goes on right after that.
  leaves();
  await vi.advanceTimersByTimeAsync(1000);
  void load(wishFor("/dish/2", "goes"));
  await vi.advanceTimersByTimeAsync(0);
  expect(loads).toHaveLength(3);
});
it("the first page loads itself again five times, waits twice as long each time, and then says why", async () => {
  const { loads } = tab(Array.from({ length: 9 }, () => 200));
  const wish = wishFor("/week", "is there");
  const once = (): Promise<unknown> => codeFor(wish, Promise.reject(GONE), true);
  for (const seconds of [2, 4, 8, 16, 32]) {
    const before = loads.length;
    void once();
    await vi.advanceTimersByTimeAsync(seconds * 1000 - 1);
    expect(loads).toHaveLength(before);
    await vi.advanceTimersByTimeAsync(1);
    expect(loads).toHaveLength(before + 1);
  }
  await expect(once()).rejects.toBe(GONE);
  expect(loads).toHaveLength(5);
  // Whoever comes from another page of the app has one that works, so that isn't counted.
  void codeFor(wishFor("/week?at=2", "goes"), Promise.reject(GONE), false);
  await vi.advanceTimersByTimeAsync(0);
  expect(loads.at(-1)).toMatch("assign");
});
