import { beforeEach, expect, it, vi } from "vitest";
import { MEANS, widths } from "#board/fixture";
import type * as Route from "#board/route";
import { Room } from "#board/room";
import { leadsSeen } from "#web/board/arrows";
import type { Sheet } from "#web/board/sheets";
import { Surface } from "#web/board/surface";

/** For how many arrows somebody has looked for a way, each time. */
const asked: number[] = [];
vi.mock("#board/route", async (load) => {
  const real = await load<typeof Route>();
  const routes: typeof real.routes = (all) => {
    asked.push(all.length);
    return real.routes(all);
  };
  return { ...real, routes };
});
beforeEach(() => {
  asked.length = 0;
});

function surfaceWith(text: string): Surface {
  const room = new Room({ n: 0, text, beside: {} });
  const nothing = (): void => {};
  const surface = new Surface(
    {
      page: "mine",
      follow: (heard) => {
        heard(room.start());
        return nothing;
      },
      send: () => Promise.resolve({ wrong: [] }),
      hand: nothing,
      hands: () => nothing,
    },
    { ...MEANS, wideOf: widths },
    { wake: nothing, refresh: nothing, follow: nothing, say: nothing },
  );
  surface.pane = { wide: 1400, high: 900, top: 46, bottom: 78, side: 24 };
  surface.strokes.open();
  return surface;
}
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

it("looks for the ways only once, and while something moves only for those around", () => {
  const surface = twelve();
  seenFrom(surface, "P5");
  expect(asked).toEqual([11]);
  // From now on all of them are known, wherever somebody looks.
  seenFrom(surface, "P9");
  surface.view = { x: 3000, y: 200, zoom: 0.5 };
  const [before] = leadsSeen(surface);
  expect(asked).toEqual([11]);
  // A hand carries a page, picture by picture. That takes the two arrows there, and those beside them.
  const page = surface.sheetNamed("P9") as Sheet;
  const from = page.at;
  surface.isMoving = true;
  for (const far of [10, 20, 30]) {
    page.at = [from[0], from[1] + far];
    seenFrom(surface, "P9");
  }
  const [after] = leadsSeen(surface);
  expect(asked.slice(1, 4)).toEqual([4, 4, 4]);
  expect(after?.name).toBe(before?.name);
  expect(after?.path.at(-1)).not.toEqual(before?.path.at(-1));
  // It lies there now, so the others follow.
  asked.length = 0;
  surface.isMoving = false;
  seenFrom(surface, "P9");
  seenFrom(surface, "P1");
  expect(asked).toEqual([11]);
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
