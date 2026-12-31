// The rings that one sees from the side, and how high each of them stands: as high as its box, or on the board.
import { expect, it } from "vitest";
import { widths } from "#board/fixture";
import { TURNS } from "#board/turn";
import { bones } from "#skin/bones";
import { surfaceWith } from "#web/board/fixture";
import { faceOf } from "#web/board/lifted";
import { markRings } from "#web/board/mark-rings";
import type { Over } from "#web/board/over";
import type { Surface } from "#web/board/surface";

const TEXT = `Home: screen, 390 x 844
  Head: 90 high, row
    New: button "New"
  List: rest
    Row: 60 high, only in filled
    Hint: text, only in empty
  Askew: 90 x 60, turned 20 left
Room: screen, 390 x 844, in front of Home
Map: screen, 390 x 844, turned 30 left
  Low: 60 high
  High: 200 high
    Go: button "Go"
  Askew: 90 x 60, turned 20 left
`;
/** All that is drawn: what it is, how far around its box it goes, and on which box or as high as that. */
function drawn(surface: Surface): readonly string[] {
  const all: string[] = [];
  const heights = new Map<string, Over>();
  const penFor = (path?: string): Over => {
    const height = JSON.stringify(path === undefined ? 0 : faceOf(surface, path));
    const pen: Partial<Over> = {
      ...{ tint: { hand: 0x111111ff, raised: 2 } as Over["tint"], view: surface.view },
      wideOf: (words, letters) => widths(words, letters),
      box: (_, { line, out }) => all.push(`${line === 1 ? "around" : "ring"} ${out} at ${height}`),
      name: (_, { box }) => all.push(`${box.name} at ${height}`),
      light: (_, { box }, { to }) => all.push(`${box.name}: ${to} at ${height}`),
      sign: (_, { box }) => all.push(`sign of ${box.name} at ${height}`),
    };
    const known = heights.get(height) ?? (pen as Over);
    heights.set(height, known);
    return known;
  };
  markRings(penFor, surface, bones.words);
  return all;
}

it("draws each ring as high as its box, and what stands on its edge over that", () => {
  const surface = surfaceWith(TEXT, { Home: [0, 0], Room: [500, 0], Map: [1000, 0] });
  surface.turnTo(TURNS[1] ?? [0, 0], true);
  const [page, list, button, room] = ["Home", "Home.List", "Home.Head.New", "Room"].map((path) =>
    faceOf(surface, path),
  ) as [number, number, number, number];
  expect([0, page, list, button, room]).toEqual(
    [0, page, list, button, room].sort((a, b) => a - b),
  );
  expect(drawn(surface)).toEqual([]);
  // The one that is selected, and the one below the mouse. A list stands on an edge with its name and its states.
  surface.pick("Home.Head.New");
  surface.hover("Home.List", "Home");
  expect([...drawn(surface)].sort()).toEqual(
    [`List at ${list}`, `ring 2 at ${button}`, `ring 2 at ${list}`].sort(),
  );
  // The word below the mouse stands on its box.
  surface.hover(undefined, "Home", { path: "Home.List", to: "empty" });
  expect(drawn(surface)).toContain(`List: empty at ${list}`);
  surface.hover(undefined, "Home");
  // Of several, each has a ring, and the line around all of them is as high as the highest.
  surface.take(["Home.List", "Home.Head.New"]);
  expect(drawn(surface).filter((one) => !one.startsWith("List"))).toEqual([
    `ring 2 at ${list}`,
    `ring 2 at ${button}`,
    `around 11 at ${button}`,
  ]);
  // Around pages, it lies on the board, also when one of them floats.
  surface.take(["Home", "Room"]);
  expect(drawn(surface)).toEqual([`ring 2 at ${page}`, `ring 2 at ${room}`, "around 11 at 0"]);
  // On a page that stands turned, it turns along with them.
  const [high, inner] = ["Map.High", "Map.High.Go"].map((path) =>
    JSON.stringify(faceOf(surface, path)),
  );
  expect(inner).not.toBe(high);
  surface.take(["Map.Low", "Map.High.Go"]);
  expect(drawn(surface).filter((one) => one.startsWith("around"))).toEqual([
    `around 11 at ${inner}`,
  ]);
  // When one of them is turned further, it's as high as the page with all of them.
  const map = JSON.stringify(faceOf(surface, "Map"));
  for (const [others, around] of [
    [["Map.High.Go", "Map.Askew"], map],
    [["Home.Head.New", "Home.Askew"], `${page}`],
  ] as const) {
    surface.take(others);
    expect(drawn(surface).at(-1), others.join()).toBe(`around 11 at ${around}`);
  }
  // What the board asks about has a thinner one.
  surface.pick(undefined);
  surface.asked = () => ["Home.Head.New"];
  expect(drawn(surface)).toEqual([`ring 3 at ${button}`]);
});
