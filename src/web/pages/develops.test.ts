// New code for a page that somebody is on, as `quickdraw-ui dev` brings it. There's no browser in here: browser/develop.spec.ts has that.
import { afterEach, expect, it, vi } from "vitest";
import { drawing, fill, screen, text } from "@fitzzero/quickdraw-ui/draw";
import type { Setter } from "#engine/screen";
import type { Values } from "#web/pages/address";
import type { Develops, Entry } from "#web/pages/develops";
import { PATIENCE } from "#web/pages/code-of";
import type { Loose, Visit } from "#web/pages/visit";

const Drawing = drawing({ Page: screen({ Says: text("Hello").example }) });
const says = (words: string): ReturnType<Loose["show"]> => fill(Drawing, "Page", { Says: words });

/** All that a tab keeps while pages load in it, one after the other. */
const newKept = (): Map<string, string> => new Map();
/** A page that has just loaded. `goTo` opens a page of the app, as the browser's address says it. */
async function load(start: Values, kept = newKept()) {
  vi.resetModules();
  const develops: Develops = {};
  vi.stubGlobal("develops", develops);
  vi.stubGlobal("sessionStorage", {
    getItem: (name: string) => kept.get(name) ?? null,
    setItem: (name: string, words: string) => kept.set(name, words),
    removeItem: (name: string) => kept.delete(name),
  });
  const mistakes: string[] = [];
  vi.stubGlobal("reportError", (error: unknown) => mistakes.push(String(error)));
  const { codeOf } = await import("#web/pages/develops");
  const { visitOf } = await import("#web/pages/visit");
  let shared = start;
  let visit: Visit | undefined;
  const set: Setter<Values> = (change) => {
    const next = change(shared);
    shared = { ...shared, ...next };
    visit?.hear(next);
  };
  develops.with?.({ set });
  const goTo = async (entry: Entry, path = "/", words: Values = {}): Promise<Visit> => {
    const here = { path, from: undefined, wide: 0, goingTo: undefined };
    const page = await codeOf(entry);
    visit?.end();
    shared = { ...shared, here };
    visit = visitOf(
      page,
      { ...shared, ...words },
      { changed: () => undefined, step: () => undefined },
    );
    visit.look();
    visit.begin();
    return visit;
  };
  /** What one sees by now, and what stands in the browser's tab. */
  const seen = (): string => {
    const [its, { values }] = (visit as Visit).look();
    return `${its.tab()}: ${(values as { Says: string }).Says}`;
  };
  const takeIn = async (): Promise<void> => (await develops.renew?.())?.();
  return { codeOf, develops, goTo, seen, takeIn, mistakes, set, shared: () => shared };
}
/** The way to the code of a page, and what stands in its file by now. */
function file(first: Loose): { readonly entry: Entry; readonly save: (next: Loose) => void } {
  let its = first;
  return {
    entry: () => Promise.resolve({ default: its }),
    save: (next) => {
      its = next;
    },
  };
}
afterEach(() => vi.unstubAllGlobals());

it("whoever is on a page gets its new code, and all that is true there stays", async () => {
  const log: string[] = [];
  const answers: ((name: string) => void)[] = [];
  const version = (n: number, more: Values = {}): Loose => ({
    tab: ({ name }) => `${String(name)} ${n}`,
    start: (_, before) => ({ name: before?.["name"] ?? "?", draft: "", ...more }),
    follow: (set, { id }) => {
      log.push(`${n} follows ${String(id)}`);
      answers.push((name) => set(() => ({ name })));
      return () => log.push(`${n} ends`);
    },
    show: (now) => says([now["draft"], ...Object.keys(more).map((name) => now[name])].join()),
  });
  const dish = file(version(1));
  const { goTo, seen, takeIn } = await load({});
  const visit = await goTo(dish.entry, "/dish/2", { id: "2" });
  answers[0]?.("Soup");
  visit.hear({ draft: "Half a sen" });
  expect(seen()).toBe("Soup 1: Half a sen");
  dish.save(version(2, { count: 7 }));
  await takeIn();
  // What only the new code has in its state comes along.
  expect(seen()).toBe("Soup 2: Half a sen,7");
  expect(log).toEqual(["1 follows 2", "1 ends", "2 follows 2"]);
  // The old code has asked for this, and the answer is as right as before.
  answers[0]?.("Pancakes");
  expect(seen()).toBe("Pancakes 2: Half a sen,7");
  answers[1]?.("Noodles");
  expect(seen()).toBe("Noodles 2: Half a sen,7");
  expect(await goTo(dish.entry, "/dish/3", { id: "3" })).not.toBe(visit);
  expect(seen()).toBe("? 2: ,7");
});
it("a page that stands in the place of another one goes on as well", async () => {
  const log: string[] = [];
  const version = (n: number): Loose => {
    const signIn: Loose = {
      tab: `Sign in ${n}`,
      start: () => ({ email: "" }),
      follow: () => {
        log.push(`${n} begins`);
        return () => log.push(`${n} ends`);
      },
      show: ({ email }) => says(String(email)),
    };
    return { tab: "Week", show: ({ me }) => (me === null ? signIn : says("a week")) };
  };
  const week = file(version(1));
  const { goTo, seen, takeIn, set } = await load({ me: null });
  const visit = await goTo(week.entry);
  // Only that page has an `email` in its state, and only it can change that.
  const [signIn] = visit.look();
  signIn.hear({ email: "ada@" });
  expect(seen()).toBe("Sign in 1: ada@");
  week.save(version(2));
  await takeIn();
  expect(seen()).toBe("Sign in 2: ada@");
  expect(visit.look()[0]).toBe(signIn);
  expect(log).toEqual(["1 begins", "1 ends", "2 begins"]);
  set(() => ({ me: "Ada" }));
  expect(seen()).toBe("Week: a week");
});
it("new code that can't show what is true right now never comes in, and the old one goes on", async () => {
  const followed = vi.fn();
  const good: Loose = {
    tab: "Dish",
    start: () => ({ draft: "" }),
    follow: followed,
    show: ({ draft }) => says(String(draft)),
  };
  const dish = file(good);
  const { goTo, seen, takeIn, mistakes } = await load({});
  const visit = await goTo(dish.entry);
  const wrong = (): never => {
    throw new Error("nobody is not defined");
  };
  for (const one of [{ show: wrong }, { tab: wrong }, { start: wrong }, { skin: wrong }]) {
    dish.save({ ...good, ...one });
    await expect(takeIn()).rejects.toThrow("nobody is not defined");
    visit.hear({ draft: `still ${Object.keys(one).join()}` });
    expect(seen()).toBe(`Dish: still ${Object.keys(one).join()}`);
  }
  // Nor does a file in which nothing is any more.
  dish.save(undefined as unknown as Loose);
  await expect(takeIn()).rejects.toThrow("no `export default`");
  expect([followed.mock.calls.length, mistakes]).toEqual([1, []]);
  dish.save({ ...good, tab: "Meal" });
  await takeIn();
  expect(seen()).toBe("Meal: still skin");
});
it("live data only begins anew where the code is another one", async () => {
  const followed = vi.fn();
  const pageWith = (name: string): Loose => ({
    tab: name,
    follow: () => followed(name) as undefined,
    show: () => says(""),
  });
  const [week, dish] = [file(pageWith("Week 1")), file(pageWith("Dish"))];
  const { goTo, seen, takeIn } = await load({});
  await goTo(week.entry);
  await goTo(dish.entry, "/dish/2");
  week.save(pageWith("Week 2"));
  await takeIn();
  expect(followed.mock.calls.flat()).toEqual(["Week 1", "Dish"]);
  // And whoever goes back there gets the new one.
  await goTo(week.entry);
  expect(seen()).toBe("Week 2: ");
});
it("a page that is on its way while new code comes is the new one, too", async () => {
  let its: Loose = { tab: "Old", show: () => says("") };
  const waits: (() => void)[] = [];
  const entry: Entry = async () => {
    const page = its;
    await new Promise<void>((then) => {
      waits.push(then);
    });
    return { default: page };
  };
  const { goTo, seen, takeIn } = await load({});
  const comes = goTo(entry);
  its = { ...its, tab: "New" };
  const taken = takeIn();
  waits.splice(0).forEach((then) => then());
  await vi.waitFor(() => expect(waits).toHaveLength(1));
  waits.splice(0).forEach((then) => then());
  await Promise.all([comes, taken]);
  expect(seen()).toBe("New: ");
});
it("code that hasn't come is asked for once more, and nobody hears of it before they go there", async () => {
  const unheard = vi.fn();
  process.on("unhandledRejection", unheard);
  let isGone = true;
  const entry: Entry = async () => {
    if (isGone) {
      throw new TypeError("Importing a module script failed.");
    }
    return { default: { tab: "Dish", show: () => says("") } };
  };
  const { codeOf } = await load({});
  // A hand is near a link.
  void codeOf(entry);
  await new Promise((then) => {
    setTimeout(then, 5);
  });
  await expect(codeOf(entry)).rejects.toThrow("Importing");
  isGone = false;
  const [one, other] = [codeOf(entry), codeOf(entry)];
  expect(one).toBe(other);
  const page = await one;
  // Without a promise in between, the next page is there before a press is over.
  expect(codeOf(entry)).toBe(page);
  expect(unheard).not.toHaveBeenCalled();
  process.off("unhandledRejection", unheard);
});
it("a page that has to load goes on with the words, and with what is on or off for all pages", async () => {
  const kept = newKept();
  const signIn: Loose = {
    tab: "Sign in",
    start: () => ({ email: "" }),
    show: ({ email }) => says(String(email)),
  };
  const week: Loose = {
    tab: "Week",
    start: () => ({
      ...{ draft: "", count: 1, isSaving: false, open: undefined, list: [] },
      ...{ note: { text: "", at: 0 }, dish: undefined },
    }),
    show: ({ me }) => (me === null ? signIn : says("")),
  };
  const shared = { me: null, isOpen: false, times: 0, find: { words: "", isWide: false } };
  const first = await load(shared, kept);
  const visit = await first.goTo(() => Promise.resolve({ default: week }), "/week", {
    ...{ at: undefined, view: undefined },
  });
  visit.look()[0].hear({ email: "ada@" });
  visit.hear({
    ...{ draft: "Half a sen", count: 5, isSaving: true, open: "menu-3", list: ["Soup"] },
    ...{ note: { text: "Salt", at: 7 }, dish: { name: "Soup" }, at: "3" },
  });
  first.set(() => ({ isOpen: true, times: 3, find: { words: "So", isWide: true } }));
  first.develops.leave?.();

  const next = await load(shared, kept);
  expect(next.shared()).toMatchObject({
    ...{ me: null, isOpen: true, times: 0, find: { words: "So", isWide: true } },
  });
  // The address says what stands behind the `?` a bit later, and it hasn't yet.
  const again = await next.goTo(() => Promise.resolve({ default: week }), "/week", {
    ...{ at: undefined, view: undefined },
  });
  expect(again.now()).toMatchObject({
    ...{ draft: "Half a sen", count: 1, isSaving: false, open: "menu-3", list: [] },
    // Half of an answer from the server never stands in the place of nothing.
    ...{ note: { text: "Salt", at: 0 }, dish: undefined, at: "3", view: undefined },
  });
  expect(next.seen()).toBe("Sign in: ada@");
  // It's only for the page that comes right after that one.
  const last = await load(shared, kept);
  const page = await last.goTo(() => Promise.resolve({ default: week }), "/week");
  expect(page.now()).toMatchObject({ draft: "", open: undefined });
});
it("what somebody has typed on one page never gets into another one, and no word where something else is by now", async () => {
  const kept = newKept();
  const pageWith = (draft: unknown): Loose => ({
    tab: "",
    start: () => ({ draft, title: "" }),
    show: () => says(""),
  });
  const first = await load({}, kept);
  (await first.goTo(pageWith(""), "/dish/2")).hear({ draft: "Dear", title: "Soup" });
  first.develops.leave?.();
  const before = new Map(kept);
  const elsewhere = await load({}, kept);
  expect((await elsewhere.goTo(pageWith(""), "/dish/3")).now()).toMatchObject({ draft: "" });
  expect((await elsewhere.goTo(pageWith(""), "/dish/2")).now()).toMatchObject({ draft: "" });
  // The new code wants a list there.
  const other = await load({}, before);
  expect((await other.goTo(pageWith([]), "/dish/2")).now()).toMatchObject({
    draft: [],
    title: "Soup",
  });
});
it("without a page that develops, and without a place to keep anything, all is as in a finished app", async () => {
  vi.resetModules();
  vi.stubGlobal("sessionStorage", undefined);
  const { codeOf } = await import("#web/pages/develops");
  const page: Loose = { tab: "Dish", show: () => says("") };
  expect((await codeOf(() => Promise.resolve({ default: page }))).tab).toBe("Dish");
  expect((codeOf(page) as Loose).tab).toBe("Dish");
});
it("re-imports a lazy look when a file is saved, rolls back a broken look, and marks a wave", async () => {
  const { bones, inDark, inLight } = await import("@fitzzero/quickdraw-ui/skin");
  const [day, night] = [inLight(bones), inDark(bones)];
  let current: unknown = day;
  const loadLook = () => Promise.resolve({ default: current });
  const { codeOf, goTo, takeIn } = await load({});
  const { lookCodeOf, takeLookWave, tell } = await import("#web/pages/develops");
  const home: Loose = { tab: "Home", show: () => says("Soup") };
  tell(
    {},
    {
      ways: [],
      options: { nowhere: home, skin: () => loadLook },
    },
  );
  await goTo(() => Promise.resolve({ default: home }));
  expect(await lookCodeOf(loadLook)).toBe(day);
  expect(lookCodeOf(loadLook)).toBe(day);
  expect(takeLookWave()).toBe(false);

  // Saving another look updates the cached value and flags a wave once.
  current = night;
  await takeIn();
  expect(lookCodeOf(loadLook)).toBe(night);
  expect([takeLookWave(), takeLookWave()]).toEqual([true, false]);

  // Saving a broken look rejects during rehearsal and keeps the previous look in place.
  current = undefined;
  await expect(takeIn()).rejects.toThrow("no `export default`");
  expect(lookCodeOf(loadLook)).toBe(night);
  expect(codeOf(home)).toBeDefined();
});
it("times out hung page and look imports in dev mode and allows a fresh retry", async () => {
  vi.useFakeTimers();
  const unheard = vi.fn();
  process.on("unhandledRejection", unheard);
  try {
    const { codeOf } = await load({});
    const { lookCodeOf } = await import("#web/pages/develops");
    let hangPage = true;
    let pageCalls = 0;
    const pageEntry: Entry = () => {
      pageCalls += 1;
      return hangPage
        ? new Promise(() => {})
        : Promise.resolve({ default: { tab: "Late", show: () => says("Late") } });
    };
    const pendingPage = codeOf(pageEntry);
    const pageError = Promise.resolve(pendingPage).catch((error: unknown) => error);
    await vi.advanceTimersByTimeAsync(PATIENCE);
    expect(String(await pageError)).toContain("Importing a module script timed out.");
    hangPage = false;
    const loadedPage = await codeOf(pageEntry);
    expect(loadedPage.tab).toBe("Late");
    expect(pageCalls).toBe(2);

    let hangLook = true;
    let lookCalls = 0;
    const fakeLook = { kind: "look" };
    const lookEntry = () => {
      lookCalls += 1;
      return hangLook ? new Promise(() => {}) : Promise.resolve({ default: fakeLook });
    };
    const pendingLook = lookCodeOf(lookEntry) as Promise<unknown>;
    const lookError = pendingLook.catch((error: unknown) => error);
    await vi.advanceTimersByTimeAsync(PATIENCE);
    expect(String(await lookError)).toContain("Importing a module script timed out.");
    hangLook = false;
    expect(await lookCodeOf(lookEntry)).toBe(fakeLook);
    expect(lookCalls).toBe(2);
    expect(unheard).not.toHaveBeenCalled();
  } finally {
    process.off("unhandledRejection", unheard);
    vi.useRealTimers();
  }
});
