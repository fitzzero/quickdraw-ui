// What a device keeps in `localStorage` for an app, and what it leaves alone.
import { afterEach, expect, it, vi } from "vitest";
import { wayOf } from "#web/pages/address";
import {
  keepInStorage,
  keptFromStorage,
  keyFor,
  matchKept,
  prefixOf,
  scopeIn,
} from "#web/pages/device";

function fakeBrowserStorage(store = new Map<string, string>()): Map<string, string> {
  vi.stubGlobal("document", {
    getElementById: () => null,
  });
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, val: string) => void store.set(key, val),
    removeItem: (key: string) => void store.delete(key),
  });
  return store;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

it("scopes keys by the app's name or the folder that all of its addresses share", () => {
  expect(keyFor("dinner", "look")).toBe("quickdraw-ui:dinner:look");
  expect(keyFor("", "look")).toBe("quickdraw-ui:look");
  expect(prefixOf(["/shop/all", "/shop/dish/[id]"])).toBe("shop");
  expect(prefixOf(["/shop/all", "/about"])).toBe("");
  expect(prefixOf(["/[shop]/all"])).toBe("");
  expect(prefixOf([])).toBe("");

  const ways = [wayOf("/shop/all", {}), wayOf("/shop/dish/[id]", {})];
  expect(scopeIn(ways)).toBe("shop");

  vi.stubGlobal("document", {
    getElementById: (id: string) =>
      id === "quickdraw-ui-first" ? { textContent: JSON.stringify({ app: "my-dinner" }) } : null,
  });
  expect(scopeIn(ways)).toBe("my-dinner");
});

it("keeps words, numbers and booleans apart, ignores unknown values, and removes defaults", () => {
  const store = fakeBrowserStorage();
  const keeps = {
    look: ["day", "night", "evening"],
    step: [1, 2],
    count: ["2"],
    isFolded: [true, false],
  } as const;
  const initial = { look: "day", step: 1, count: "1", isFolded: false };

  keepInStorage(keeps, "dinner", initial, {
    look: "evening",
    step: 2,
    count: "2",
    isFolded: false,
  });
  expect(Object.fromEntries(store)).toEqual({
    "quickdraw-ui:dinner:look": '"evening"',
    "quickdraw-ui:dinner:step": "2",
    "quickdraw-ui:dinner:count": '"2"',
  });
  expect(keptFromStorage(keeps, "dinner")).toEqual({
    look: "evening",
    step: 2,
    count: "2",
  });

  // `"2"` never matches `2`, `2` never matches `"2"`, and stale values from an older version are ignored.
  store.set("quickdraw-ui:dinner:step", '"2"');
  store.set("quickdraw-ui:dinner:count", "2");
  store.set("quickdraw-ui:dinner:look", '"retired-look"');
  store.set("quickdraw-ui:dinner:isFolded", "false");
  expect(keptFromStorage(keeps, "dinner")).toEqual({ isFolded: false });

  // Choosing what `start` begins with anyway, or clearing on sign-out, removes the entry.
  keepInStorage(keeps, "dinner", initial, {
    look: "day",
    step: 1,
    count: undefined,
    isFolded: false,
  });
  expect([...store.keys()]).toEqual([]);
  expect(matchKept("evening", ["day", "evening"])).toEqual(["evening"]);
  expect(matchKept(null, ["day"])).toBeUndefined();
});

it("never touches localStorage in Node, and runs without error when a browser forbids it", () => {
  const getter = vi.fn(() => {
    throw new Error("SecurityError");
  });
  Object.defineProperty(globalThis, "localStorage", {
    get: getter,
    configurable: true,
  });
  // Without `document`, as in Node 22+, the getter isn't even called.
  expect(keptFromStorage({ look: ["night"] }, "dinner")).toEqual({});
  expect(getter).not.toHaveBeenCalled();

  // With `document` in a strict browser, `SecurityError` is caught cleanly on read and write.
  vi.stubGlobal("document", { getElementById: () => null });
  expect(keptFromStorage({ look: ["night"] }, "dinner")).toEqual({});
  expect(() =>
    keepInStorage({ look: ["night"] }, "dinner", { look: "day" }, { look: "night" }),
  ).not.toThrow();
  expect(getter).toHaveBeenCalled();
});
