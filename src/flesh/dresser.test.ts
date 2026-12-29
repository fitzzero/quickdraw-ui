import { expect, it } from "vitest";
import { button, column, drawing, link, picture, row, screen, text } from "#draw/index";
import { type Fixture, layPage } from "#engine/fixture";
import type { Spot } from "#engine/flesh";
import type { Part } from "#engine/given";
import { MORE, Shapes } from "#engine/shape";
import { asLook, dress } from "#flesh/dress";
import { Tailor } from "#flesh/dresser";
import { GROUND, kindOf, type Numbers, read } from "#flesh/numbers";
import { bones } from "#skin/bones";

const Page = drawing({
  Home: screen({
    Save: button("Save"),
    Trips: link("Trips").on,
    Card: row.many({ Name: text }),
    List: column.scrolls({ Hint: text("Hi") }),
  }),
});
const [WHITE, GRAY, BLACK] = [0xffffffff, 0x808080ff, 0x000000ff];
const { paper, words } = asLook(bones);
const skin = dress(Page, {
  ...{ name: "x", words, paper: { ...paper, depths: [0] }, behind: { fill: WHITE } },
  kinds: {
    button: {
      fill: WHITE,
      ink: BLACK,
      hover: { fill: BLACK, ink: WHITE, ms: 100 },
      press: { fill: GRAY },
    },
    link: { fill: WHITE, hover: { fill: BLACK }, on: { fill: GRAY } },
    column: { line: 1, edge: BLACK, fill: WHITE },
  },
  many: { fill: WHITE, hover: { fill: BLACK } },
});
const nothing = (): void => undefined;
const values = (onPress: (() => void) | null = nothing): object => ({
  ...{ Save: onPress, Trips: "/trips" },
  Card: { items: [1, 2], row: () => ({ Name: "Ada", onPress: nothing }), shared: undefined },
});
const newPage = (given = values()): Fixture =>
  layPage(Page, "Home", { wide: 400, high: 800 }, { skin, values: given });

/** What the dresser draws of a box at this time, and the color of its words. */
function draw(
  tailor: Tailor,
  { find }: Fixture,
  part: Part,
  { name, time, isWhole = false }: { name: string; time: number; isWhole?: boolean },
): { readonly all: readonly Numbers[]; readonly fill: number | undefined; readonly ink: number } {
  const shapes = new Shapes();
  tailor.begin(time, isWhole);
  tailor.open(part);
  const ink = tailor.box(part, find(name, part), { x: 0, y: 0, wide: 10, high: 10 }, shapes);
  const own = Array.from({ length: shapes.count }, (_, k) => k).filter(
    (k) => ![MORE, GROUND].includes(kindOf(shapes, k)),
  );
  const all = own.map((k) => read(shapes, k));
  return { all, fill: all[0]?.[0], ink };
}
const light = (color = 0): number => color >>> 24;

it("glides to a state and back, quick at first, and turns around on its way", () => {
  const [page, tailor] = [newPage(), new Tailor(skin.paper)];
  const { part, find } = page;
  const spot: Spot = { part, at: find("Save").at };
  const see = (time: number): readonly [fill: number, ink: number, isMoving: boolean] => {
    const { fill, ink } = draw(tailor, page, part, { name: "Save", time });
    return [light(fill), light(ink), tailor.isMoving(part)];
  };
  expect(see(1000)).toEqual([255, 0, false]);
  expect(tailor.touch([spot], undefined)).toEqual([part]);
  expect(see(2000)).toEqual([255, 0, true]);
  // Halfway in time, it has three quarters behind it.
  expect(see(2050)).toEqual([64, 191, true]);
  expect(tailor.touch([], undefined)).toEqual([part]);
  // From there it goes back, and takes as long as for the whole way.
  expect(see(2050)).toEqual([64, 191, true]);
  expect(see(2100)).toEqual([207, 48, true]);
  expect(see(2150)).toEqual([255, 0, false]);
});

it("knows what counts more: nobody can use it, somebody chose it, a press, the mouse", () => {
  const [page, tailor] = [newPage(), new Tailor(skin.paper)];
  const { part, find } = page;
  const [save, trips] = ["Save", "Trips"].map((name) => ({ part, at: find(name).at }));
  const fillOf = (name: string, time: number): number | undefined =>
    draw(tailor, page, part, { name, time }).fill;
  tailor.touch([save as Spot, trips as Spot], save);
  fillOf("Save", 0);
  expect([fillOf("Save", 500), fillOf("Trips", 500)]).toEqual([GRAY, GRAY]);
  // Another box is held down now, and this one only has the mouse on it.
  tailor.touch([save as Spot], trips);
  fillOf("Save", 1000);
  expect(fillOf("Save", 1500)).toBe(BLACK);

  const dead = newPage(values(null));
  const off = new Tailor(skin.paper);
  off.touch([{ part: dead.part, at: dead.find("Save").at }], undefined);
  expect(draw(off, dead, dead.part, { name: "Save", time: 0 }).fill).toBe(WHITE);
});

it("says which parts look different, and nothing when none does", () => {
  const [{ part, find, rowsAt }, tailor] = [newPage(), new Tailor(skin.paper)];
  const [one, two] = rowsAt(part, find("Card").at) as [Part, Part];
  expect(tailor.touch([{ part: one, at: 0 }], undefined)).toEqual([one]);
  expect(tailor.touch([{ part: two, at: 0 }], undefined)).toEqual([one, two]);
  // Its hint has nothing to say about the mouse.
  expect(
    tailor.touch(
      [
        { part: two, at: 0 },
        { part, at: find("Hint").at },
      ],
      undefined,
    ),
  ).toEqual([]);
});

it("draws the edge of what scrolls later than the rest, and boxes that nobody sees only when asked", () => {
  const [page, tailor] = [newPage(), new Tailor(skin.paper)];
  const { part, find } = page;
  const [list] = draw(tailor, page, part, { name: "List", time: 0 }).all;
  expect([list?.[0], list?.[3]]).toEqual([WHITE, 0]);
  const shapes = new Shapes();
  tailor.edge(part, find("List"), { x: 0, y: 0, wide: 1, high: 1 }, shapes);
  const edge = read(shapes, 0);
  expect([edge[0], edge[3]]).toEqual([0, BLACK]);
  expect(draw(tailor, page, part, { name: "Hint", time: 0 }).all).toHaveLength(0);
  expect(draw(tailor, page, part, { name: "Hint", time: 0, isWhole: true }).all).toHaveLength(1);
});

it("draws only the shadow of a box that its picture covers, and the edge of its state over that", () => {
  const Card = drawing({ Card: screen({ Face: picture.wide(40).high(40).to("Card") }) });
  const look = dress(Card, {
    ...{
      name: "y",
      words,
      paper: { ...paper, shadow: BLACK, depths: [0] },
      behind: { fill: WHITE },
    },
    kinds: {
      picture: {
        ...{ fill: WHITE, line: 2, edge: BLACK, shadow: { soft: 4, strong: 1 } },
        hover: { edge: GRAY, ms: 100 },
      },
    },
  });
  const { part, find } = layPage(Card, "Card", { wide: 40, high: 40 }, { skin: look, values: {} });
  const [tailor, face] = [new Tailor(look.paper), find("Face")];
  const see = (time: number): readonly (readonly (number | undefined)[])[] => {
    const shapes = new Shapes();
    tailor.begin(time, false);
    tailor.open(part);
    tailor.box(part, face, { x: 0, y: 0, wide: 40, high: 40 }, shapes, true);
    const next = shapes.count;
    tailor.edge(part, face, { x: 0, y: 0, wide: 40, high: 40 }, shapes);
    return [0, next].map((shape) => [0, 3, 6].map((k) => read(shapes, shape)[k]));
  };
  expect(see(0)).toEqual([
    [0, 0, BLACK],
    [0, BLACK, 0],
  ]);
  tailor.touch([{ part, at: face.at }], undefined);
  see(1000);
  const [, [, edge] = []] = see(1100);
  expect(edge).toBe(GRAY);
  expect(tailor.isMoving(part)).toBe(false);
});
