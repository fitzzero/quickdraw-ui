import { afterEach, expect, it, vi } from "vitest";
import { entriesWith } from "#web/pages/entries";
import { keptNow } from "#web/pages/kept";

const SITE = "https://app.test";

interface StackEntry {
  url: URL;
  state: unknown;
}

/** A fake browser tab with a history stack and optional Navigation API index. */
function tab(start = "/", withNavigation = true) {
  vi.useFakeTimers();
  const stack: StackEntry[] = [{ url: new URL(start, SITE), state: null }];
  let cursor = 0;
  const goes: number[] = [];
  const writes: string[] = [];

  const current = (): StackEntry => stack[cursor] as StackEntry;
  const loc = {
    get href() {
      return current().url.href;
    },
    get origin() {
      return current().url.origin;
    },
    get pathname() {
      return current().url.pathname;
    },
    get search() {
      return current().url.search;
    },
    get hash() {
      return current().url.hash;
    },
  };
  const win = {
    setTimeout: globalThis.setTimeout.bind(globalThis),
    ...(withNavigation
      ? {
          navigation: {
            get currentEntry() {
              return { index: cursor };
            },
          },
        }
      : {}),
  };
  const hist = {
    scrollRestoration: "auto" as ScrollRestoration,
    get length() {
      return stack.length;
    },
    get state() {
      return current().state;
    },
    pushState: (state: unknown, _: string, url: string) => {
      writes.push(`push:${url}`);
      stack.splice(cursor + 1);
      stack.push({ url: new URL(url, current().url), state: structuredClone(state) });
      cursor = stack.length - 1;
    },
    replaceState: (state: unknown, _: string, url: string) => {
      writes.push(`replace:${url}`);
      stack[cursor] = { url: new URL(url, current().url), state: structuredClone(state) };
    },
    go: (delta: number) => {
      goes.push(delta);
      const next = cursor + delta;
      if (next >= 0 && next < stack.length) {
        cursor = next;
      }
    },
  };

  vi.stubGlobal("window", win);
  vi.stubGlobal("location", loc);
  vi.stubGlobal("history", hist);

  const search = { value: "" };
  const entries = entriesWith(
    () => ({ focus: undefined, views: [] }),
    () => search.value,
  );
  const enter = (
    path: string,
    coming: "is there" | "goes" | "replaces" = "is there",
    same = false,
  ) => {
    const come = entries.come(new URL(path, SITE).href, coming, same);
    let entered = false;
    come.enter(() => {
      entered = true;
    });
    expect(entered).toBe(true);
  };
  const moveTo = (nextCursor: number) => {
    cursor = nextCursor;
  };
  const pushHash = (hash: string) => {
    stack.splice(cursor + 1);
    const next = new URL(current().url.href);
    next.hash = hash;
    stack.push({ url: next, state: null });
    cursor = stack.length - 1;
  };

  const setState = (at: number, state: unknown) => {
    const entry = stack[at];
    if (entry) {
      entry.state = state;
    }
  };

  return {
    entries,
    enter,
    moveTo,
    pushHash,
    setState,
    stack,
    goes,
    writes,
    search,
    cursor: () => cursor,
    here: () => loc.pathname + loc.search + loc.hash,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

for (const withNav of [true, false]) {
  it(`restores single Back, multi-step app.back(), and Forward via history.go (navigation=${withNav})`, () => {
    const t = tab("/", withNav);
    t.enter("/", "is there");
    t.enter("/week", "goes");
    expect(t.cursor()).toBe(1);
    expect(t.here()).toBe("/week");

    // Simulate Back onto `/` which then throws during arrive.
    t.moveTo(0);
    expect(t.entries.isBack()).toBe(false);
    t.entries.write();
    t.entries.restore();
    expect(t.goes.at(-1)).toBe(1);
    expect(t.cursor()).toBe(1);
    expect(t.here()).toBe("/week");
    expect(t.entries.isBack()).toBe(true);

    // Take two steps on `/week`, then `app.back()` onto `/` which throws.
    t.entries.step("?at=2");
    t.search.value = "?at=2";
    t.entries.step("?at=3");
    t.search.value = "?at=3";
    expect(t.cursor()).toBe(3);
    expect(t.entries.back()).toBe(true);
    expect(t.goes.at(-1)).toBe(-3);
    expect(t.cursor()).toBe(0);
    expect(t.entries.isBack()).toBe(false);
    // `turns.ts` calls `entries.write()` before rehearsing the target page.
    t.entries.write();
    t.entries.restore();
    expect(t.goes.at(-1)).toBe(3);
    expect(t.cursor()).toBe(3);
    expect(t.here()).toBe("/week?at=3");
    expect(t.entries.isBack()).toBe(true);

    // Go Back to `/week?at=2` (succeeds), then Forward to `/week?at=3` which throws.
    t.moveTo(2);
    expect(t.entries.isBack()).toBe(false);
    t.enter("/week?at=2", "is there");
    t.moveTo(3);
    expect(t.entries.isBack()).toBe(false);
    t.entries.restore();
    expect(t.goes.at(-1)).toBe(-1);
    expect(t.cursor()).toBe(2);
    expect(t.here()).toBe("/week?at=2");
    expect(t.entries.isBack()).toBe(true);
  });

  it(`restores across #hash entries and externally emptied history.state (navigation=${withNav})`, () => {
    const t = tab("/", withNav);
    t.enter("/", "is there");
    t.pushHash("#further");
    expect(t.entries.isBack()).toBe(false);
    expect(t.entries.isOurs()).toBe(true);
    t.enter("/#further", "is there", true);
    expect(t.cursor()).toBe(1);
    expect(keptNow()?.spot).toBe(1);

    // External code empties `history.state` on the active `/#further` entry.
    t.setState(1, null);
    // Back onto `/` fails.
    t.moveTo(0);
    expect(t.entries.isBack()).toBe(false);
    t.entries.restore();
    expect(t.goes.at(-1)).toBe(1);
    expect(t.cursor()).toBe(1);
    // Landing back on `/#further` with emptied state is recognized as returning to `own`.
    expect(t.entries.isBack()).toBe(true);
  });
}

it("uses kept.out when app.back() lands on an entry without spot and without Navigation API", () => {
  const t = tab("/", false);
  t.enter("/", "is there");
  // Simulate an older app version's state without `spot`.
  t.setState(0, { "quickdraw-page": { id: "old", from: undefined, out: 1 } });
  t.enter("/week", "goes");
  t.entries.step("?at=2");
  t.search.value = "?at=2";
  expect(t.cursor()).toBe(2);

  expect(t.entries.back()).toBe(true);
  expect(t.cursor()).toBe(0);
  expect(t.entries.isBack()).toBe(false);
  t.entries.write();
  t.entries.restore();
  expect(t.goes.at(-1)).toBe(2);
  expect(t.cursor()).toBe(2);
  expect(t.entries.isBack()).toBe(true);
});

it("falls back to replaceState only when no step delta can be determined, and does nothing on forward failure", () => {
  const t = tab("/", false);
  t.enter("/", "is there");
  t.enter("/week", "goes");
  const writesBefore = t.writes.length;

  // Forward navigation failure leaves cursor on `/week` with `isLed = false`.
  t.entries.restore();
  expect(t.goes).toEqual([]);
  expect(t.writes.length).toBe(writesBefore);

  // Move to an entry with no `spot` and no Navigation API without `app.back()`.
  t.setState(0, null);
  t.moveTo(0);
  expect(t.entries.isBack()).toBe(false);
  t.entries.restore();
  expect(t.goes).toEqual([]);
  expect(t.here()).toBe("/week");
  expect(t.writes.at(-1)).toBe("replace:/week");
  expect(keptNow()).toBeDefined();
});

it("omits unknown spot after Back to a state-cleared entry so a later failed Forward does not step forward", () => {
  const t = tab("/", false);
  t.enter("/", "is there");
  t.enter("/week", "goes");
  expect(keptNow()?.spot).toBe(1);

  // External code clears index 0's history.state, then the user goes Back to `/`.
  t.setState(0, null);
  t.moveTo(0);
  expect(t.entries.isBack()).toBe(false);
  t.enter("/", "is there", false);
  expect(keptNow()?.spot).toBeUndefined();

  // Forward to `/week` (which still has `spot: 1`) fails: must not call `history.go(+1)`.
  t.moveTo(1);
  expect(t.entries.isBack()).toBe(false);
  t.entries.restore();
  expect(t.goes).toEqual([]);
  expect(t.here()).toBe("/");
  expect(t.writes.at(-1)).toBe("replace:/");
});

it("does not let same-path hash matching override a non-zero Navigation API delta in isBack", () => {
  const t = tab("/", true);
  t.enter("/", "is there");
  t.pushHash("#a");
  t.enter("/#a", "is there", true);
  t.pushHash("#b");
  t.enter("/#b", "is there", true);

  // Clear `#a`'s state, fail Back onto `/`, then land on `#a` (index 1) instead of `#b` (index 2).
  t.setState(1, null);
  t.moveTo(0);
  expect(t.entries.isBack()).toBe(false);
  t.entries.restore();
  expect(t.goes.at(-1)).toBe(2);

  // Simulate landing at index 1 (`/#a`, cleared state) while `isReturning` is true.
  t.moveTo(1);
  expect(t.entries.isBack()).toBe(false);
});
