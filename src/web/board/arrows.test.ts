import { beforeEach, expect, it, vi } from "vitest";
import { end, type Rect } from "#board/rect";
import type * as Route from "#board/route";
import type * as SideBySide from "#board/side-by-side";
import { leadsSeen, sharesOn } from "#web/board/arrows";
import { surfaceWith } from "#web/board/fixture";
import { seenRect, type Sheet } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";

/** For how many arrows somebody has looked for a way, and how many of them had to make room for each other, each time. */
const asked: [ways: number, beside: number][] = [];
let ways = 0;
vi.mock("#board/route", async (load) => {
  const real = await load<typeof Route>();
  const route: typeof real.route = (ends) => {
    ways++;
    return real.route(ends);
  };
  return { ...real, route };
});
vi.mock("#board/side-by-side", async (load) => {
  const real = await load<typeof SideBySide>();
  const sideBySide: typeof real.sideBySide = (all, ends) => {
    asked.push([ways, all.length]);
    ways = 0;
    return real.sideBySide(all, ends);
  };
  return { ...real, sideBySide };
});
beforeEach(() => {
  asked.length = 0;
});

/** Twelve pages, and an arrow from each of them to the next one. */
function twelve(): Surface {
  const names = Array.from({ length: 12 }, (_, k) => `P${k}`);
  const pages = names.map((name) => `${name}: screen, 390 x 844\n  Go: button "Go"\n`);
  const arrows = names.slice(1).map((name, k) => `P${k} -> ${name}\n`);
  return surfaceWith(`${pages.join("\n")}\n${arrows.join("")}`);
}
/** The arrows that one sees with the mouse on this page. */
function seenFrom(surface: Surface, page: string): readonly string[] {
  surface.below = page;
  return leadsSeen(surface).map(({ name }) => name);
}

it("shows the arrows of the page that one looks at, and a selected one always", () => {
  const surface = twelve();
  expect(seenFrom(surface, "P5")).toEqual(["P4 -> P5", "P5 -> P6"]);
  surface.note("P0 -> P1");
  expect(seenFrom(surface, "P5")).toEqual(["P0 -> P1", "P4 -> P5", "P5 -> P6"]);
  // What is selected counts for more than what is below the mouse.
  surface.pick("P9.Go");
  expect(seenFrom(surface, "P5")).toEqual(["P8 -> P9", "P9 -> P10"]);
  // From very far away, there's nothing left to see of them.
  surface.view = { ...surface.view, zoom: 0.05 };
  expect(seenFrom(surface, "P5")).toEqual([]);
});

it("shows all arrows of a back end, however many pages there are", () => {
  const pages = Array.from({ length: 12 }, (_, k) => `P${k}: screen, 390 x 844\n`);
  const surface = surfaceWith(`${pages.join("\n")}
Services: 200 x 300
  Doors: service

Data: 200 x 300
  Chats: database

Services.Doors -> Data.Chats: asks
Data -> Services
P0 -> P1
P1 -> Data: goes there directly
`);
  const always = ["Services.Doors -> Data.Chats", "Data -> Services"];
  expect(seenFrom(surface, "P7")).toEqual(always);
  // One that comes from a screen belongs to that one, although it ends in the back end.
  expect(seenFrom(surface, "P1")).toEqual([...always, "P0 -> P1", "P1 -> Data"]);
});

it("shows what somebody else has just drawn, wherever that is and however far away", () => {
  const surface = twelve();
  surface.shareOfNew = (name) => (name === "P0 -> P1" ? 0.5 : 0);
  expect(seenFrom(surface, "P5")).toEqual(["P0 -> P1", "P4 -> P5", "P5 -> P6"]);
  const shares = leadsSeen(surface).map(sharesOn(surface));
  expect(shares).toEqual([0.5, 1, 1]);
  surface.view = { ...surface.view, zoom: 0.05 };
  expect(seenFrom(surface, "P5")).toEqual(["P0 -> P1"]);
});

it("is quiet on the page where it begins and on the one where it ends", () => {
  const surface = surfaceWith(`One: screen, 390 x 844
  Go: button "Go", 100 wide

Two: screen, 390 x 844
  Name: field, 100 wide, right

One.Go -> Two.Name: opens
One -> Two
Two.Name -> Two
`);
  const [there, whole, within] = leadsSeen(surface);
  const [one, go, two, name] = ["One", "One.Go", "Two", "Two.Name"].map((path) =>
    seenRect(surface, path),
  ) as [Rect, Rect, Rect, Rect];
  // From the button to the edge of its page, and from the edge of the other one to the field.
  expect(there?.quiet).toEqual([end(one, 0) - end(go, 0), name.x - two.x]);
  // From page to page, it runs over nothing. And right beside the edge there's nothing to be quiet for.
  expect(whole?.quiet).toEqual([0, 0]);
  expect(within?.quiet).toEqual([0, 0]);
});

it("looks for the ways only once, and while something moves only for those around", () => {
  const surface = twelve();
  seenFrom(surface, "P5");
  expect(asked).toEqual([[11, 11]]);
  // From now on all of them are known, wherever somebody looks.
  seenFrom(surface, "P9");
  surface.view = { x: 3000, y: 200, zoom: 0.5 };
  const [before] = leadsSeen(surface);
  expect(asked).toEqual([[11, 11]]);
  // A hand carries a page, picture by picture. That takes the two arrows there, and those beside them make room.
  const page = surface.sheetNamed("P9") as Sheet;
  const from = page.at;
  surface.isMoving = true;
  for (const far of [10, 20, 30]) {
    page.at = [from[0], from[1] + far];
    seenFrom(surface, "P9");
  }
  const [after] = leadsSeen(surface);
  expect(asked.slice(1, 4)).toEqual([2, 2, 2].map((count) => [count, 4]));
  expect(after?.name).toBe(before?.name);
  expect(after?.path.at(-1)).not.toEqual(before?.path.at(-1));
  // It lies there now, so the others follow.
  asked.length = 0;
  surface.isMoving = false;
  seenFrom(surface, "P9");
  seenFrom(surface, "P1");
  expect(asked).toEqual([[11, 11]]);
});

it("leaves an arrow out until the boxes at both its ends have opened", () => {
  const surface = surfaceWith(`Home: screen, 390 x 844
  Save: button "Save"
  Main: rest
    Note: button "Saved"

Save -> Note: shows`);
  const { glide } = surface.sheetNamed("Home") as Sheet;
  const at = glide.goal.page.cells.findIndex(({ box }) => box.name === "Note");
  const names = (): readonly string[] => seenFrom(surface, "Home");
  expect(names()).toEqual(["Home.Save -> Home.Main.Note"]);
  // It doesn't point at the box around instead, because it's going to be there in a moment.
  glide.hide([at]);
  expect(names()).toEqual([]);
  glide.open(at);
  glide.step(16);
  expect(names()).toEqual(["Home.Save -> Home.Main.Note"]);
});
