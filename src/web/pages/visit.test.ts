import { afterEach, expect, it, vi } from "vitest";
import { drawing, fill, screen, text } from "@fitzzero/quickdraw-ui/draw";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import type { Setter } from "#engine/screen";
import type { Values } from "#web/pages/address";
import { aroundWith } from "#web/pages/around";
import { looksWith } from "#web/pages/stage";
import { type Loose, visitOf } from "#web/pages/visit";

const Drawing = drawing({ Page: screen({ Says: text("Hello").example }) });
const says = (words: unknown): ReturnType<Loose["show"]> =>
  fill(Drawing, "Page", { Says: String(words) });
const around = { me: "Ada", here: { path: "/", from: undefined, wide: 0, goingTo: undefined } };
const heard = { changed: vi.fn(), step: vi.fn() };
/** The words that one sees, and what stands in the tab. */
const seen = (visit: ReturnType<typeof visitOf>): readonly unknown[] => {
  const [its, { values }] = visit.look();
  return [its.tab(), (values as Values)["Says"]];
};
/** What the browser hears of all mistakes. */
function reports(): readonly unknown[] {
  const all: unknown[] = [];
  vi.stubGlobal("reportError", (error: unknown) => all.push(String(error)));
  return all;
}
afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

it("shows what is true around the page, in its address and on it, and says when that changes", () => {
  let set: Setter<Values> = () => undefined;
  const page: Loose = {
    tab: ({ name }) => String(name ?? "A dish"),
    follow: (own) => {
      set = own;
      return undefined;
    },
    show: ({ me, id, name }) => says(`${me} ${id} ${name ?? "nothing yet"}`),
  };
  const visit = visitOf(page, { ...around, id: "2" }, heard);
  expect(seen(visit)).toEqual(["A dish", "Ada 2 nothing yet"]);
  visit.begin();
  set(() => ({ name: "Soup" }));
  expect(seen(visit)).toEqual(["Soup", "Ada 2 Soup"]);
  set(() => ({ name: "Soup" }));
  expect(heard.changed).toHaveBeenCalledTimes(1);
  visit.end();
  set(() => ({ name: "Pancakes" }));
  expect(heard.changed).toHaveBeenCalledTimes(1);
});
it("begins with what was true there before, when the page wants that, and with nothing old from around it", () => {
  const page: Loose = {
    tab: "",
    start: (_, before) => before ?? { draft: "" },
    show: ({ me, draft }) => says(`${me}: ${draft}`),
  };
  expect(seen(visitOf(page, around, heard))).toEqual(["", "Ada: "]);
  const before = { me: "Ben", draft: "Dear" };
  expect(seen(visitOf(page, around, heard, before))).toEqual(["", "Ada: Dear"]);
});
it("another page can stand in its place, and both keep what they have", () => {
  const ended = vi.fn();
  const signIn: Loose = {
    tab: "Sign in",
    follow: () => ended,
    show: ({ me }) => says(`nobody: ${me}`),
  };
  const page: Loose = {
    tab: "Our week",
    start: () => ({ typed: "Soup" }),
    show: ({ me, typed }) => (me === null ? signIn : says(typed)),
  };
  const visit = visitOf(page, around, heard);
  expect(seen(visit)).toEqual(["Our week", "Soup"]);
  visit.hear({ me: null });
  expect(seen(visit)).toEqual(["Sign in", "nobody: null"]);
  visit.begin();
  visit.hear({ me: "Ben" });
  // What ends there can lead somebody elsewhere. So it waits until nobody draws a picture any more.
  expect(seen(visit)).toEqual(["Our week", "Soup"]);
  expect(ended).not.toHaveBeenCalled();
  visit.begin();
  expect(ended).toHaveBeenCalledTimes(1);
});
it("what stands in the place of a page ends before the next one begins, and with that page", () => {
  const log: string[] = [];
  const pageWith = (name: string): Loose => ({
    tab: name,
    follow: () => {
      log.push(`${name} begins`);
      return () => log.push(`${name} ends`);
    },
    show: () => says(name),
  });
  const all: Readonly<Record<string, Loose>> = { a: pageWith("a"), b: pageWith("b") };
  const page: Loose = { tab: "", show: ({ in: name }) => all[name as string] ?? says("") };
  const visit = visitOf(page, { ...around, in: "a" }, heard);
  visit.begin();
  visit.hear({ in: "b" });
  visit.look();
  visit.begin();
  expect(log.splice(0)).toEqual(["a begins", "a ends", "b begins"]);
  visit.hear({ in: "none" });
  visit.look();
  // Nobody has let the next one begin yet.
  visit.end();
  expect(log).toEqual(["b ends"]);
});
it("each page that stands in the place of another one gets its live data", () => {
  const begun: string[] = [];
  const pageWith = (name: string, next?: Loose): Loose => ({
    tab: name,
    follow: () => void begun.push(name),
    show: () => next ?? says(name),
  });
  const visit = visitOf(pageWith("Week", pageWith("Sign in", pageWith("Too late"))), around, heard);
  expect(seen(visit)).toEqual(["Too late", "Too late"]);
  visit.begin();
  visit.begin();
  expect(begun).toEqual(["Week", "Sign in", "Too late"]);
});
it("a page that only comes into the place because of live data gets its own, however many come one after the other", () => {
  const begun: string[] = [];
  const last: Loose = {
    tab: "Closed",
    follow: () => void begun.push("Closed"),
    show: () => says(""),
  };
  const next: Loose = {
    tab: "No such dish",
    follow: (set) => {
      begun.push("No such dish");
      set(() => ({ isClosed: true }));
    },
    show: ({ isClosed }) => (isClosed ? last : says("")),
  };
  const page: Loose = {
    tab: "A dish",
    follow: (set) => {
      begun.push("A dish");
      // As a store does that knows already that there is no such dish.
      set(() => ({ name: null }));
    },
    show: ({ name }) => (name === null ? next : says(name)),
  };
  const visit = visitOf(page, around, heard);
  expect(seen(visit)).toEqual(["A dish", "undefined"]);
  visit.begin();
  expect(begun).toEqual(["A dish", "No such dish", "Closed"]);
  expect(seen(visit)).toEqual(["Closed", ""]);
});
it("two pages that lead to each other for ever cost nobody the others", () => {
  const reported = reports();
  const pageWith = (isOpen: boolean): Loose => ({
    tab: "",
    follow: () => visit.hear({ isOpen }) as undefined,
    show: () => says(""),
  });
  const [open, closed] = [pageWith(false), pageWith(true)];
  const page: Loose = { tab: "", show: ({ isOpen }) => (isOpen ? open : closed) };
  const visit = visitOf(page, { ...around, isOpen: true }, heard);
  visit.begin();
  expect(reported).toEqual([expect.stringContaining("never comes to rest")]);
});
it("live data never gets the page's own state, or it would begin anew with each answer", () => {
  const taken: Values[] = [];
  let set: Setter<Values> = () => undefined;
  const page: Loose = {
    tab: "",
    start: () => ({ name: undefined, draft: "" }),
    follow: (own, { id, ...others }) => {
      set = own;
      taken.push({ id, ...others });
      return undefined;
    },
    show: ({ name }) => says(name),
  };
  const visit = visitOf(page, { ...around, id: "2", find: undefined }, heard);
  visit.begin();
  const first = { ...around, id: "2", find: undefined };
  // Each answer is another object, and what somebody types is the page's own as well.
  set(() => ({ name: {} }));
  set(() => ({ name: {}, draft: "Dear" }));
  expect(taken).toEqual([first]);
  // But what stands behind the `?` isn't, and neither is what comes later around it.
  set(() => ({ find: "Soup" }));
  visit.hear({ isNight: true });
  expect(taken.slice(1)).toEqual([
    { ...first, find: "Soup" },
    { ...first, find: "Soup", isNight: true },
  ]);
});
it("a mistake costs what it would show, and not the page", () => {
  const reported = reports();
  let set: Setter<Values> = () => undefined;
  const page: Loose = {
    tab: ({ list = [] }) => `${(list as readonly string[]).length} dishes`,
    follow: (own) => {
      set = own;
      set(() => ({ list: null }));
      throw new Error("no server");
    },
    show: ({ list = [] }) => says((list as readonly string[]).length),
  };
  const visit = visitOf(page, around, heard);
  expect(seen(visit)).toEqual(["0 dishes", "0"]);
  visit.begin();
  expect(seen(visit)).toEqual(["0 dishes", "0"]);
  expect(reported).toEqual([
    "Error: no server",
    ...[expect.stringContaining("TypeError"), expect.stringContaining("TypeError")],
  ]);
  set(() => ({ list: ["Soup"] }));
  expect(seen(visit)).toEqual(["1 dishes", "1"]);
  const broken = visitOf({ tab: "", show: ({ list }) => says((list as string).length) }, {}, heard);
  expect(() => broken.look()).toThrow(TypeError);
});
it("live data can change what it goes by, such as when a store is made that knows something at once", () => {
  const reported = reports();
  /** For all visits, as in the file of a page. It asks once, and it tells what it knows already. */
  let store: object | undefined;
  const newStore = (tell: (rights: readonly string[]) => void): object => {
    asked.push("the server");
    tell(["cook"]);
    return {};
  };
  const [asked, heardOf]: [string[], unknown[]] = [[], []];
  const page: Loose = {
    tab: "",
    follow: (_, { rights }) => {
      store ??= newStore((all) => visit.hear({ rights: all }));
      heardOf.push(rights);
    },
    show: ({ rights }) => says(rights),
  };
  const visit = visitOf(page, { ...around, rights: [] }, heard);
  visit.begin();
  expect([asked, heardOf]).toEqual([["the server"], [[], ["cook"]]]);
  expect(seen(visit)).toEqual(["", "cook"]);
  expect(reported).toEqual([]);
});
it("live data that changes what it goes by each time costs nobody the page", () => {
  const reported = reports();
  const page: Loose = {
    tab: "",
    follow: (_, { times }) => visit.hear({ times: Number(times) + 1 }) as undefined,
    show: ({ times }) => says(`${Number(times) > 9}`),
  };
  const visit = visitOf(page, { ...around, times: 0 }, heard);
  visit.begin();
  expect(seen(visit)).toEqual(["", "true"]);
  expect(reported).toEqual([expect.stringContaining("never comes to rest")]);
});
it("when the page in the place of another one can't be shown, one still sees what was there", () => {
  const reported = reports();
  const broken: Loose = {
    tab: "Broken",
    show: ({ list }) => says((list as string).length),
  };
  const page: Loose = {
    tab: "A dish",
    follow: (set) => set(() => ({ isGone: true })) as undefined,
    show: ({ isGone }) => (isGone ? broken : says("One moment")),
  };
  const visit = visitOf(page, around, heard);
  expect(seen(visit)).toEqual(["A dish", "One moment"]);
  visit.begin();
  expect(seen(visit)).toEqual(["A dish", "One moment"]);
  expect(reported[0]).toContain("TypeError");
});
it("live data that can't end well keeps nobody on the page", () => {
  const reported = reports();
  const page: Loose = {
    tab: "",
    follow: () => () => {
      throw new Error("no such line");
    },
    show: () => says(""),
  };
  const visit = visitOf(page, around, heard);
  visit.begin();
  visit.end();
  expect(reported).toEqual(["Error: no such line"]);
});
it("whoever changes something while a page says what it is hears that it's too early, and nothing has changed", () => {
  const all = aroundWith({ me: "Ada" }, [], vi.fn(), vi.fn());
  const share = (): void => all.share(() => ({ me: "Ben" }));
  const page: Loose = { tab: "", show: () => says("") };
  const early: Readonly<Record<string, Loose>> = {
    "its own state": {
      ...page,
      show: (_, set) => {
        set(() => ({ times: 1 }));
        return says("");
      },
    },
    "what stands behind the ?": {
      ...page,
      show: (_, _set, step) => {
        step(() => ({ at: "2" }));
        return says("");
      },
    },
    "what all pages share, in `show`": { ...page, show: () => (share(), says("")) },
    "the same in `start`": { ...page, start: () => (share(), {}) },
    "the same in `tab`": { ...page, tab: () => (share(), "") },
  };
  for (const [what, one] of Object.entries(early)) {
    expect(() => seen(visitOf(one, around, heard)), what).toThrow("Too early");
  }
  const looks = looksWith(() => (share(), bones), all.now);
  expect(() => looks.of(visitOf(page, around, heard))).toThrow("Too early");
  expect(heard.step).not.toHaveBeenCalled();
  expect(all.now()).toMatchObject({ me: "Ada" });
  // Afterwards, everybody can.
  share();
  expect(all.now()).toMatchObject({ me: "Ben" });
});
