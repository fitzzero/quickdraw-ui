import { expect, it } from "vitest";
import {
  button,
  column,
  drawing,
  field,
  link,
  row,
  screen,
  text,
  title,
  toggle,
} from "#draw/index";
import { type Page, prepare } from "#engine/page";
import { bones } from "#skin/bones";
import { withoutNames } from "#skin/skin";
import { contrast } from "#twin/contrast";
import { colors } from "#twin/colors";
import office from "../../garden/office";
import quickdraw from "../../garden/quickdraw";

const Home = drawing({
  Home: screen({
    Heading: title("Lamps"),
    Lamp: row.many({ Name: text.rest, Buy: button("Buy"), More: link("More") }),
    Find: field("Find a lamp"),
    Dark: toggle("Dark"),
    Note: column.over("Home").at("bottom")({ Sent: text("Sent") }),
  }),
});
/** The names of the boxes that a rule is for. */
const boxesIn = (page: Page, says: string): readonly string[] => {
  const [line = ""] = contrast(page)
    .split("\n")
    .filter((one) => one.startsWith(".b") && one.includes(says));
  const ids = [...line.matchAll(/\.b(\d+)/g)].map(([, id]) => Number(id));
  const all = page.cells.flatMap((cell) => [cell, ...(cell.rows?.cells ?? [])]);
  return ids.map((id) => all.find((cell) => cell.id === id && !cell.rows)?.box.name ?? "?");
};

it("gives an edge to whatever one sees as a box, and to nothing that is only words", () => {
  const page = prepare(Home, "Home", withoutNames(bones));
  const seen = boxesIn(page, "outline:1px solid CanvasText");
  expect(seen).toEqual(expect.arrayContaining(["Lamp", "Buy", "Find", "Note"]));
  expect(seen).not.toEqual(expect.arrayContaining(["Heading"]));
  for (const name of ["Home", "Heading", "Name", "Dark", "Sent"]) {
    expect(seen, name).not.toContain(name);
  }
  // Nothing shines through what lies on top.
  expect(boxesIn(page, "background:Canvas!")).toEqual(["Note"]);
});

it("is stronger than the colors of a look, which come after it", () => {
  for (const skin of [office, quickdraw]) {
    const page = prepare(Home, "Home", skin);
    // Some of them run into each other, and browsers would keep those.
    const isRunning = colors(page).includes("linear-gradient");
    expect(isRunning).toBe(skin === quickdraw);
    expect(boxesIn(page, "background-image:none!important")).toEqual([
      "Home",
      ...boxesIn(page, "outline:1px solid CanvasText"),
    ]);
  }
});
