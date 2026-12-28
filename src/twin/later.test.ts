import { expect, it } from "vitest";
import { box, button, column, drawing, field, row, same, screen, service } from "#draw/index";
import { later } from "#twin/later";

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
    "Dragon: in front of or behind another box",
    "Tag: placed beside another box",
  ]);
  expect([...later(odd, "Gate"), ...later(odd, "Phone")]).toEqual([]);
});
