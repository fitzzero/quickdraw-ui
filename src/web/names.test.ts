// What a box is called on every page that has it. Whoever goes from one page to another finds it again by that.
import { expect, it } from "vitest";
import { column, drawing, link, row, same, screen, title } from "#draw/index";
import { prepare } from "#engine/page";
import { bones } from "#skin/bones";
import { hasBox, scrollersOf } from "#web/names";
import type { Twin } from "#web/twin";

const shop = drawing({
  Frame: screen({ Side: column({ Lamps: column.scrolls({ Lamp: link.many }) }) }),
  Home: screen.row({
    Left: same("Frame.Side"),
    Main: column({ Hello: title("Hello") }),
    Right: same("Home.Left"),
  }),
  Phone: screen({ Main: same("Home.Main"), Side: same("Home.Right").over("Phone") }),
});
const NAMES = [
  ...["Home", "Home.Main.Hello", "Home.Left", "Frame.Side", "Frame.Side (2)", "Frame.Side (3)"],
  ...["Frame.Side.Lamps", "Frame.Side.Lamps (2)", "Frame.Side.Lamps.Lamp", "Phone", "Phone.Side"],
];
const namesOn = (page: string): readonly string[] => {
  const twin = { page: prepare(shop, page, bones) } as Twin;
  return NAMES.filter((name) => hasBox(twin, shop, [name]));
};

it("calls a borrowed box by its part, and a second one of the same part apart from the first", () => {
  expect(namesOn("Home")).toEqual([
    ...["Home", "Home.Main.Hello", "Frame.Side", "Frame.Side (2)"],
    ...["Frame.Side.Lamps", "Frame.Side.Lamps (2)", "Frame.Side.Lamps.Lamp"],
  ]);
  expect(namesOn("Phone")).toEqual([
    ...["Home.Main.Hello", "Frame.Side", "Frame.Side.Lamps", "Frame.Side.Lamps.Lamp", "Phone"],
  ]);
});
it("says what scrolls on a page, and which way, without what stands in a row", () => {
  const week = drawing({
    Week: screen({
      Days: row.scrolls({ Day: link.many }),
      Meals: column.scrolls({ Meal: column.many({ Steps: row.scrolls({ Step: link.many }) }) }),
      Fixed: column({ Hello: title("Hello") }),
    }),
  });
  const page = prepare(week, "Week", bones);
  const numberOf = (name: string): number =>
    page.cells.find(({ box }) => box.name === name)?.id ?? Number.NaN;
  expect(scrollersOf(week, page)).toEqual({
    "Week.Days": [numberOf("Days"), 1],
    "Week.Meals": [numberOf("Meals"), 0],
  });
});
