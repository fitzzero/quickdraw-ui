import { expect, it } from "vitest";
import { MEANS } from "#board/fixture";
import { layPage } from "#board/lay";
import { readText } from "#bones/text";
import { APART, heightsOf, STEP } from "#engine/heights";

/** The upper face of a layer that stands on the page itself. What somebody can press stands right on it. */
const FACE = STEP + 8;

/** Where each box of a page begins, and how thick it is, by its name. `pressed` are names as well. */
function heights(
  text: string,
  ...pressed: readonly string[]
): Record<string, readonly [foot: number, thick: number]> {
  const { tree } = readText(text);
  const { page } = layPage(tree, tree.boxes[0]?.name ?? "", MEANS);
  const own = page.cells.filter(({ box }) => pressed.includes(box.name)).map(({ at }) => at);
  const { foot, thick } = heightsOf(page, new Set(own));
  return Object.fromEntries(
    page.cells.map(({ at, box }) => [box.name, [foot[at] ?? -1, thick[at] ?? -1] as const]),
  );
}

it("makes a layer of each box that holds others, one step above the one that it's in", () => {
  const found = heights(`Home: screen, 390 x 844
  Head: 64 high, row
    Inner: 40 x 40
  Free: 200 high
`);
  expect(found).toMatchObject({ Home: [0, 8], Head: [STEP, 8], Free: [STEP, 8] });
  expect(found["Inner"]).toEqual([STEP * 2, 8]);
});

it("lets everything stand out that somebody can press, right from the box that it's in", () => {
  const found = heights(
    `Home: screen, 390 x 844
  Head: 64 high, row
    Save: button "Save"
    Name: field "Name"
    Sound: toggle "Sound"
    More: link "More"
  Card: 90 high, row
    Face: picture, 40 x 40
  Room: 90 high, row
    Free: 40 x 40
`,
    "Card",
  );
  expect(found).toMatchObject({ Save: [FACE, 14], Name: [FACE, 8] });
  expect(found).toMatchObject({ Sound: [FACE, 8], More: [FACE, 8] });
  // What is in it lies on its upper face, like in any other box.
  expect(found).toMatchObject({ Card: [8, 14], Face: [8 + 14, 0] });
  expect(found).toMatchObject({ Room: [STEP, 8], Free: [STEP * 2, 8] });
});

it("lets all else lie flat on the box that it's in", () => {
  const found = heights(`Home: screen, 390 x 844
  Name: title "Home"
  Head: 64 high, row
    Face: picture, 40 x 40
    Says: text "Hello"
    Thing: model, 40 x 40
`);
  expect(found).toMatchObject({ Name: [8, 0], Face: [FACE, 0], Says: [FACE, 0], Thing: [FACE, 0] });
});

it("doesn't count boxes that only put others in order", () => {
  const found = heights(`Home: screen, 390 x 844
  Row: row
    Column
      Save: button "Save"
`);
  expect(found).toMatchObject({ Row: [8, 0], Column: [8, 0], Save: [8, 14] });
});

it("believes the drawing, and nothing in a thick box sinks into it", () => {
  const found = heights(`Home: screen, 390 x 844
  Block: 200 high, 60 thick
    Save: button "Save"
  Thing: model, 200 high, 30 thick
`);
  expect(found).toMatchObject({ Block: [STEP, 60], Save: [STEP + 60, 14], Thing: [8, 30] });
});

it("keeps what lies over a page clear above it", () => {
  const found = heights(`Home: screen, 390 x 844
  Head: 64 high, row
    Save: button "Save"
  Ask: over Home, middle
    Yes: button "Yes"
`);
  const [foot = 0] = found["Ask"] ?? [];
  expect(foot).toBeGreaterThanOrEqual(FACE + 14 + STEP);
  expect(found["Yes"]?.[0]).toBe(foot + 8);
});

it("lets two that lie over the same page be as high, and what lies over one of them higher", () => {
  const found = heights(`Home: screen, 390 x 844
  Ask: over Home, middle
    Yes: button "Yes"
  Tip: over Home, top
  Menu: over Ask, bottom
`);
  expect(found["Ask"]).toEqual([8 + APART, 8]);
  expect(found["Tip"]).toEqual(found["Ask"]);
  expect(found["Menu"]).toEqual([8 + APART + 8 + 14 + APART, 8]);
});
