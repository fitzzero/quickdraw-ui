import { afterEach, expect, it, vi } from "vitest";
import { drawing, fill, screen, text } from "@fitzzero/quickdraw-ui/draw";
import type { Setter } from "#engine/screen";
import type { Values } from "#web/pages/address";
import { aroundWith } from "#web/pages/around";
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
  expect(seen(visit)).toEqual(["Our week", "Soup"]);
  expect(ended).toHaveBeenCalledTimes(1);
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
  expect(reported).toEqual([expect.stringContaining("Each time that `follow` runs")]);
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
it("whoever changes something while a page is shown hears that it's too early, and nothing has changed", () => {
  const all = aroundWith({ me: "Ada" }, [], vi.fn(), vi.fn());
  const changes: Record<string, (set: Setter<Values>, step: Setter<Values>) => void> = {
    "its own state": (set) => set(() => ({ times: 1 })),
    "what stands behind the ?": (_, step) => step(() => ({ at: "2" })),
    "what all pages share": () => all.share(() => ({ me: "Ben" })),
  };
  for (const [what, change] of Object.entries(changes)) {
    const page: Loose = {
      tab: "",
      show: (_, set, step) => {
        change(set, step);
        return says("");
      },
    };
    expect(() => visitOf(page, around, heard).look(), what).toThrow("in `show`");
  }
  expect(heard.step).not.toHaveBeenCalled();
  expect(all.now()).toMatchObject({ me: "Ada" });
  // Afterwards, everybody can.
  all.share(() => ({ me: "Ben" }));
  expect(all.now()).toMatchObject({ me: "Ben" });
});
