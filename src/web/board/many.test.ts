// What a list costs in which one sees two more of a box.
import { expect, it } from "vitest";
import { widths } from "#board/fixture";
import { layPage } from "#board/lay";
import { newRuler } from "#board/letters";
import { heightsOn } from "#board/stands-out";
import { readText } from "#bones/text";
import { Composer } from "#engine/frame";
import { STEP } from "#engine/heights";
import { drawPart, newDrawn } from "#engine/part";
import { SHAPE, type Shapes } from "#engine/shape";
import { bones } from "#skin/bones";
import { withoutNames } from "#skin/skin";
import { Glide } from "#web/board/glide";
import { Ink } from "#web/board/ink";
import { manyBehind, placeCopies } from "#web/board/many";
import type { Letters } from "#web/letters/letters";

/** Names would only be in the way here: a row of many has none. */
const SKIN = withoutNames(bones);
/**
 * Draws the page with its copies, as whoever looks from the side sees it. Each line of words is one shape here. Says how
 * often it asked how wide words are.
 */
function draw(
  more: string,
  high = "60 high",
): {
  readonly shapes: Shapes;
  readonly asked: number;
  readonly places: number;
} {
  const { tree } = readText(`Page: screen, 390 x 844
  List: rest
    Chat: row, ${high}${more}
      Photo: picture, 40 x 40
      Who: text "Ada"
      Go: button "Go"
`);
  let asked = 0;
  const ruler = newRuler((...of) => {
    asked += 1;
    return widths(...of);
  });
  const laid = layPage(tree, "Page", { skin: SKIN, ruler });
  const store: Partial<Letters> = {
    wideOf: (words, letters) => widths(words, letters),
    put: (_, { x, y, place }, shapes) =>
      shapes.box({ x, y, wide: 1, high: 1 }, { place, fill: 255 }),
  };
  const ink = new Ink(ruler, store as Letters, SKIN);
  ink.behind = manyBehind(ink);
  const glide = new Glide(laid);
  ink.goal = glide.goal.part;
  const drawn = newDrawn();
  drawPart(glide.part, SKIN.paper, ink, drawn, -1, 0, heightsOn(laid));
  const composer = new Composer({ drawnOf: newDrawn, rowsOf: () => [], scrolledTo: () => 0 });
  const clip = { left: 0, top: 0, right: 390, bottom: 844, round: 0 };
  const views = composer.place(glide.part, { x: 0, y: 0, scale: 1, clip });
  placeCopies(composer, glide, views);
  return { shapes: drawn.shapes, asked, places: composer.places.count };
}
/** How high the shapes of one place stand above the board, in their order. */
function heightsIn({ words, count }: Shapes, place: number): readonly number[] {
  const lower = (at: number): number => (words[at] ?? 0) & 0xffff;
  return Array.from({ length: count }, (_, k) => k * SHAPE)
    .filter((at) => lower(at + 5) === place)
    .map((at) => lower(at + 9));
}

it("costs the shapes of two more boxes and a place for each, and no layout", () => {
  const [one, many] = [draw(""), draw(", many")];
  // Its fill, the cross of the picture, the words, and the button with its words.
  const own = (many.shapes.count - one.shapes.count) / 2;
  expect(own).toBe(5);
  expect(many.asked).toBe(one.asked);
  expect(many.places - one.places).toBe(2);
});

it("stands as high as the first one from the side, and a pile lies at the foot of its box", () => {
  const { shapes } = draw(", many");
  const [page, one, two] = [0, 1, 2].map((place) => heightsIn(shapes, place)) as [
    ...[readonly number[], readonly number[], readonly number[]],
  ];
  // The row is a layer on the list, and that's one on the page. The button stands out of it.
  const row = STEP * 2 + 8;
  expect(page).toEqual([8, STEP + 8, row, row, row, row + 14, row + 14]);
  expect([one, two]).toEqual([page.slice(2), page.slice(2)]);
  // Without any room, there are two more edges, right below the box.
  const pile = draw(", many", "rest").shapes;
  expect(heightsIn(pile, 0).slice(0, 5)).toEqual([8, STEP + 8, STEP * 2, STEP * 2, row]);
});
