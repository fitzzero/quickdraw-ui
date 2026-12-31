// What each page of an app says and shows before anybody has opened it. A build writes that into its HTML (src/node/picture.ts).
import { expect, it } from "vitest";
import {
  column,
  drawing,
  each,
  field,
  fill,
  link,
  picture,
  row,
  same,
  screen,
  title,
} from "#draw/index";
import { bones } from "#skin/bones";
import { inDark, withoutNames } from "#skin/skin";
import { waysOf } from "#web/pages/address";
import { type Ahead, pagesAhead } from "#web/pages/ahead";
import type { Entry } from "#web/pages/code-of";
import { LOOK, lookOf } from "#web/pages/look";
import type { Options } from "#web/pages/turns";
import type { Loose } from "#web/pages/visit";

const Drawing = drawing({
  Dish: screen({
    Name: title("Soup").example,
    Photo: picture.wide(48).high(48),
    Edit: link("Edit"),
  }),
  All: screen({ Dishes: column.scrolls({ Dish: row.many({ Name: link("Soup").example }) }) }),
  "All wide": screen.row({
    Find: field("Find a dish"),
    Dishes: same("All.Dishes"),
  }),
  "Not found": screen({ Sorry: title("There is nothing here") }),
});
type Now = Readonly<Record<string, unknown>> & {
  readonly here: { readonly path: string; readonly wide: number; readonly isDark: boolean };
};
/** A page as the compiler sees it behind its own types. */
const page = (more: Partial<Record<keyof Loose, unknown>>): Loose =>
  ({ tab: "Soup", show: () => fill(Drawing, "Not found", {}), ...more }) as Loose;
const nowhere = page({ tab: "Not found" });
const skin = withoutNames(bones);
const night = inDark(skin);

/** What an app with these pages says about each of them, by its path. */
async function ahead(
  table: Readonly<Record<string, Entry>>,
  options: Partial<Record<keyof Options, unknown>> = {},
): Promise<(path?: string) => Ahead> {
  const all = await pagesAhead(
    { ways: waysOf(table), options: { nowhere, skin, ...options } as Options },
    {},
  );
  return (path) => {
    const found = all.find((one) => one.path === path);
    if (!found) {
      throw new Error(`${path} isn't there`);
    }
    return found;
  };
}
const why = ({ unknown }: Ahead): readonly string[] =>
  unknown.map(({ what, error }) => `${what}: ${(error as Error).message}`);
const wordsIn = (html = ""): string => html.replaceAll(/<[^>]*>/g, " ").trim();

it("each window has the page that one sees there, and one that looks the same isn't there twice", async () => {
  const dishes = each(["Soup", "Cake"], (name) => ({ Name: { says: name, to: `/${name}` } }));
  const all = page({
    show: ({ here }: Now) =>
      here.wide >= 900
        ? fill(Drawing, "All wide", {
            Find: { value: "", onType: null },
            Dishes: { Dish: dishes },
          })
        : fill(Drawing, "All", { Dish: dishes }),
  });
  // Nobody has to say them in their order.
  const said = await ahead({ "/": all }, { widths: [1200, 900, 0, 600] });
  const { windows } = said("/");
  expect(windows.map(({ wide }) => wide)).toEqual([0, 900]);
  expect(windows.map(({ body }) => body.includes("<input"))).toEqual([false, true]);
  for (const { head, body, views } of windows) {
    expect(wordsIn(body)).toMatch(/Soup\s+Cake/);
    // All that `write` gives: by day and at night, and whoever has made it.
    expect(head).toContain("(prefers-color-scheme:dark)");
    expect(body).toMatch(/^<main data-made="|^<div data-made="/);
    // In both windows, the list has the same name, and in each its own number.
    const [[name, [id, isAcross]] = ["", [0, 0]]] = Object.entries(views);
    expect([name, isAcross]).toEqual(["All.Dishes", 0]);
    expect(body).toContain(`class="b${id}"`);
  }
  expect(said().windows.map(({ body }) => wordsIn(body))).toEqual(["There is nothing here"]);
});
it("one sees a page with the look and the ground of its own", async () => {
  const said = await ahead(
    { "/": page({}), "/late": page({ skin: night }), "/me": page({ skin: undefined }) },
    { skin: ({ isLate }: Now) => (isLate ? night : skin), start: () => ({ isLate: false }) },
  );
  expect(said("/").ground).toEqual(["#fcfbf8", "#121316"]);
  expect(said("/late").ground).toEqual(["#121316", "#121316"]);
  expect(said("/me").ground).toEqual(said("/").ground);
  const lookIn = (path: string): string | undefined =>
    new RegExp(`^<style ${LOOK}="([^"]+)"`).exec(said(path).windows[0]?.head ?? "")?.[1];
  expect([lookIn("/"), lookIn("/late")]).toEqual([lookOf(skin), lookOf(night)]);
  expect(lookOf(skin)).not.toBe(lookOf(night));
});
it("a page can say what it's about, by what is true before anybody has opened it", async () => {
  const about = ({ id, me }: Now): object => ({
    says: `Dish ${String(id)} of ${String(me)}`,
    // Whatever isn't data gets into no HTML.
    is: { "@type": "Recipe", cook: () => "nobody", made: new Date(0), none: undefined },
  });
  const said = await ahead(
    { "/": page({ about: "All dishes." }), "/dish/[id]": page({ about }), "/none": page({}) },
    { start: () => ({ me: "Ada" }) },
  );
  expect(said("/").about).toEqual({ says: "All dishes." });
  expect(said("/dish/[id]").about).toEqual({
    says: "Dish [id] of Ada",
    is: { "@type": "Recipe", made: "1970-01-01T00:00:00.000Z" },
  });
  expect(said("/none").about).toBeUndefined();
});
it("when another page stands in the place of one, that's the one that anybody sees", async () => {
  const signedOut = page({
    tab: "Sign in",
    skin: night,
    show: () => fill(Drawing, "Dish", { Name: "Sign in", Photo: undefined, Edit: "/sign-in" }),
  });
  const said = await ahead({
    "/week": page({ tab: "Our week", about: "What we eat.", show: () => signedOut }),
    "/bill": page({ about: "One", show: () => page({ about: "Two" }) }),
  });
  const { title: tab, about, ground, windows } = said("/week");
  expect([tab, ground?.[0], wordsIn(windows[0]?.body)]).toEqual([
    ...["Sign in", "#121316"],
    expect.stringMatching(/^Sign in\s+Edit$/),
  ]);
  // It says nothing about itself, so it's still about the week.
  expect(about).toEqual({ says: "What we eat." });
  expect(said("/bill").about).toEqual({ says: "Two" });
});
it("that nobody has a dish called [id] says nothing about any other one", async () => {
  const DISHES = ["1", "2"];
  const show = ({ id }: Now): unknown =>
    DISHES.includes(String(id))
      ? fill(Drawing, "Dish", { Name: "Soup", Photo: undefined, Edit: "/" })
      : nowhere;
  const said = await ahead({
    "/dish/[id]": page({ show, about: "One of our dishes." }),
    "/closed": page({ show: () => nowhere }),
  });
  const { title: tab, about, ground, windows, unknown } = said("/dish/[id]");
  expect([tab, windows, unknown]).toEqual([undefined, [], []]);
  expect([about, ground]).toEqual([{ says: "One of our dishes." }, ["#fcfbf8", "#121316"]]);
  // Without a word in its address, there is only this one, and it's really gone.
  expect([said("/closed").title, said("/closed").windows.length]).toEqual(["Not found", 1]);
});
it("a browser asks for no picture whose address nobody knows yet, and shows no letter of that", async () => {
  const pictures =
    (src: (id: string) => string, name: (id: string) => string) =>
    ({ id = "soup" }: Now): unknown =>
      fill(Drawing, "Dish", {
        ...{ Name: "Soup", Edit: "/" },
        Photo: { src: src(encodeURIComponent(String(id))), says: name(String(id)) },
      });
  const byWord = (id: string): string => `/dishes/${id}.png`;
  const said = await ahead({
    "/a/[id]": page({ show: pictures(byWord, () => "Soup") }),
    "/b/[id]": page({ show: pictures(byWord, (id) => id) }),
    "/c/[id]": page({
      show: pictures(
        () => "/pan.png",
        (id) => `Dish ${id}`,
      ),
    }),
    "/d/[id]": page({
      show: pictures(
        () => "",
        (id) => id,
      ),
    }),
    "/soup": page({ show: pictures(byWord, (id) => id) }),
  });
  const seen = Array.from(["/a/[id]", "/b/[id]", "/c/[id]", "/d/[id]", "/soup"], (path) => {
    const body = said(path).windows[0]?.body ?? "";
    return [/ data-letter="([^"]*)"/, /<img[^<]* src="([^"]*)"/].map((one) => one.exec(body)?.[1]);
  });
  // Until the picture is there, one sees the letter below it.
  expect(seen).toEqual([
    ["S", undefined],
    [undefined, undefined],
    ["D", "/pan.png"],
    [undefined, undefined],
    ["s", "/dishes/soup.png"],
  ]);
});
it("one hears what of a page needs a browser, and all else of it is there", async () => {
  const needs = (what: string) => (): never => {
    throw new ReferenceError(`${what} is not defined`);
  };
  const said = await ahead(
    {
      "/": page({}),
      "/tab": page({ tab: needs("document"), about: "Fine." }),
      "/about": page({ about: needs("location") }),
      "/show": page({ show: needs("window") }),
      "/start": page({ start: needs("localStorage") }),
      "/skin": page({ skin: needs("matchMedia") }),
      "/wide": page({
        show: ({ here }: Now) => (here.wide ? needs("screen")() : fill(Drawing, "Not found", {})),
      }),
      "/code": () => Promise.reject(new Error("It isn't there")),
    },
    { widths: [900] },
  );
  const all = ["/", "/tab", "/about", "/show", "/start", "/skin", "/wide", "/code"].map((path) => {
    const one = said(path);
    return [path, one.title, one.about?.says, one.windows.length, why(one).join()];
  });
  expect(all).toEqual([
    ["/", "Soup", undefined, 1, ""],
    ["/tab", undefined, "Fine.", 1, "tab: document is not defined"],
    ["/about", "Soup", undefined, 1, "about: location is not defined"],
    ["/show", undefined, undefined, 0, "page: window is not defined"],
    ["/start", undefined, undefined, 0, "page: localStorage is not defined"],
    ["/skin", "Soup", undefined, 0, "page: matchMedia is not defined"],
    ["/wide", "Soup", undefined, 0, "page: screen is not defined"],
    ["/code", undefined, undefined, 0, "page: It isn't there"],
  ]);
  // What all of them share can need one as well.
  const none = await ahead({ "/": page({}) }, { start: needs("localStorage") });
  expect([why(none("/")), why(none())]).toEqual([
    ["page: localStorage is not defined"],
    ["page: localStorage is not defined"],
  ]);
});
it("nobody changes anything while a page says what it is", async () => {
  let set: ((change: () => object) => void) | undefined;
  const said = await ahead({
    "/": page({
      show: (_: Now, change: typeof set) => {
        set = change;
        return fill(Drawing, "Not found", {});
      },
      about: () => {
        set?.(() => ({ a: 1 }));
        return "Never";
      },
    }),
  });
  expect(why(said("/"))).toEqual([expect.stringMatching(/^about: /)]);
});
it("explores only the kept choices and dark side that a page or its look reads", async () => {
  const evening: typeof skin = {
    ...night,
    name: "Evening",
    fonts: { Inter: "/assets/inter-1.woff2" },
  };
  const loadEvening = () => Promise.resolve({ default: evening });
  const all = await pagesAhead(
    {
      ways: waysOf({
        "/": page({
          tab: ({ language }: Now) => (language === "de" ? "Gerichte" : "Dishes"),
          show: ({ language, here }: Now) =>
            fill(Drawing, "Dish", {
              Name: `${language === "de" ? "Suppe" : "Soup"} ${here.isDark ? "night" : "day"}`,
              Photo: undefined,
              Edit: "/",
            }),
        }),
        "/plain": page({}),
      }),
      options: {
        nowhere,
        start: () => ({ look: undefined, language: "en", unused: 1 }),
        keeps: { look: ["day", "evening"], language: ["en", "de"], unused: [1, 2, 3, 4] },
        skin: ({ look, here }: Now) => {
          const picked = look ?? (here.isDark ? "evening" : "day");
          return picked === "evening" ? loadEvening : skin;
        },
      } as Options,
    },
    { "src/evening.ts": loadEvening },
  );
  const home = all.find((one) => one.path === "/");
  const plain = all.find((one) => one.path === "/plain");
  // `unused` is never read, so it multiplies neither looks nor bodies; `"en"` is `start()`'s default so it's stripped from `keeps`.
  expect(home?.choices?.keeps).toEqual({ look: ["day", "evening"], language: ["de"] });
  // Unchosen day vs night splits on `here.isDark`: inline `darkWindows` carries the unchosen night body without an external file.
  expect(home?.darkWindows).toHaveLength(1);
  expect(wordsIn(home?.windows[0]?.body)).toContain("Soup day");
  expect(wordsIn(home?.darkWindows?.[0]?.body)).toContain("Soup night");
  expect(home?.defaultPreloads).toBeUndefined();
  expect(home?.choices?.looks.some((l) => l.lookFile === "src/evening.ts")).toBe(true);
  // `/plain` never reads `language` or `here.isDark` in `show`/`tab`, so it has zero body variants and zero `darkWindows`.
  expect([plain?.darkWindows, plain?.choices?.bodies]).toEqual([undefined, []]);
});
