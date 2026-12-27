import { readdirSync } from "node:fs";
import { expect, it } from "vitest";
import {
  box,
  button,
  column,
  drawing,
  field,
  row,
  same,
  screen,
  service,
} from "@fitzzero/quickdraw-ui/draw";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import { sample, write } from "@fitzzero/quickdraw-ui/twin";
import Chats from "../chats/drawing";
import { stepsOf } from "./arrows";
import { DRAWINGS } from "./drawings";
import { later } from "./later";
import { pagesOf } from "./pages";

it("shows every drawing of this repository", () => {
  const files = readdirSync("drawings").map((file) => file.replace(".ts", ""));
  expect(Object.keys(DRAWINGS)).toEqual(expect.arrayContaining(files));
});

it.each([true, false])("has a page for each screen, and one for a whole back end", (isNarrow) => {
  const pages = Object.entries(DRAWINGS).flatMap(([file, one]) => pagesOf(file, one, isNarrow));
  expect(new Set(pages.map(({ key }) => key)).size).toBe(pages.length);
  for (const { drawing: found, screen: name } of pages) {
    const values = sample(found, name);
    expect(() => write({ drawing: found, screen: name, values }, bones)).not.toThrow();
  }
  const [back] = pagesOf("night-post", DRAWINGS["night-post"] ?? Chats, isNarrow);
  expect(back).toMatchObject({ name: "Night post", wide: isNarrow ? 390 : 1280, arrows: 14 });
});

it("follows the arrows", () => {
  const steps = [...stepsOf(Chats, "Chats").values()];
  expect(steps).toEqual([
    { does: "show", key: "Ask" },
    { does: "hide", key: "Ask" },
  ]);
  const one = DRAWINGS["one-chat"] ?? Chats;
  expect([...stepsOf(one, "Chats page").values()]).toContainEqual({
    does: "go",
    screen: "Chat page",
  });
  // A part used again keeps the arrows of that part.
  expect([...stepsOf(one, "Chat phone").values()]).toContainEqual({ does: "show", key: "Drawer" });
});

it("says what a page can't show yet", () => {
  const odd = drawing({
    Home: screen({
      Gold: box.thick(12),
      Ruby: box.thick(8).turned(30, "left"),
      Coin: box.thick(4),
      Plan: field("Write a plan").rest,
      Note: field("Note").high(200),
      Line: row({ Find: field("Find").rest, Go: button("Go") }),
      Menu: column.over("Home").below("Line")({ Out: button("Out") }),
      Dragon: box.over("Home").behind("Ruby"),
      Tag: box.rightOf("Gold"),
    }),
    Gate: service,
    // A part says for this one that it lies on top.
    Phone: screen({ More: button("More"), Menu: same("Home.Menu").below("More") }),
  });
  expect(later(odd, "Home")).toEqual([
    "Gold and Coin: solid",
    "Ruby: solid and turned",
    "Plan and Note: a field for many lines",
    "Dragon: in front of or behind another box",
    "Tag: placed beside another box",
  ]);
  expect([...later(odd, "Gate"), ...later(odd, "Phone")]).toEqual([]);
});
