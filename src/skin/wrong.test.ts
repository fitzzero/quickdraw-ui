// Something is wrong with a field or a switch. One sees that in every look, by day and at night, and never by a color alone,
// because not everybody can tell two of them apart.
import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { column, drawing, field, fill, screen, toggle } from "#draw/index";
import { layPage } from "#engine/fixture";
import { take } from "#engine/given";
import { MORE, Shapes } from "#engine/shape";
import { type Cell, prepare } from "#engine/page";
import { asLook, dress } from "#flesh/dress";
import { Tailor } from "#flesh/dresser";
import { GROUND, kindOf, LINE, read } from "#flesh/numbers";
import { bones } from "#skin/bones";
import { contrast } from "#skin/fixture";
import { inked } from "#skin/ink";
import { INKS } from "#skin/inks";
import { type Color, inDark, inLight, type Skin, withoutNames } from "#skin/skin";
import { css } from "#twin/color";
import { colors } from "#twin/colors";
import { contrast as inContrast } from "#twin/contrast";

const Page = drawing({
  Home: screen({
    Name: field("Name"),
    Mute: toggle("Mute"),
    // This one stands in a box of its own.
    Say: field("Say").lines(3),
    Card: column({ Deep: field("Deep") }),
  }),
});
const GARDEN = await Promise.all(
  readdirSync("garden")
    .filter((file) => file.endsWith(".ts"))
    .map(async (file) => {
      const name = file.replace(".ts", "");
      const { default: look } = (await import(`../../garden/${name}.ts`)) as { default: Skin };
      return [name, look] as const;
    }),
);
const INKED = INKS.map((ink) => [`the bones in ${ink.name}`, inked(ink, bones)] as const);
const ALL = [["the bones", bones] as const, ...INKED, ...GARDEN].flatMap(([name, skin]) => [
  [`${name} by day`, inLight(skin)] as const,
  [`${name} at night`, inDark(skin)] as const,
]);
const cellOf = (skin: Skin, name: string): Cell => {
  const cell = prepare(Page, "Home", skin).cells.find(({ box }) => box.name === name);
  if (!cell) {
    throw new Error(`There is no ${name}.`);
  }
  return cell;
};
/** So far apart something without words has to be from what is around it, to be seen. That's from WCAG. */
const SEEN = 3;
const isClear = (color: Color): boolean => color % 256 === 0;

describe.each(ALL)("in %s", (_, skin) => {
  it("has an edge that is thicker by a whole pixel, and that one sees", () => {
    for (const name of ["Name", "Say", "Deep", "Mute"]) {
      const { look } = cellOf(skin, name);
      const { edge, line, fill: ground } = look.wrong;
      expect(line, name).toBeGreaterThanOrEqual(Math.max(2, look.line + 1));
      const inside = isClear(ground) ? skin.paper.ground : ground;
      expect(contrast(edge, inside), `the edge of ${name}`).toBeGreaterThanOrEqual(SEEN);
    }
  });
  it("lets one read what stands in there, and what a switch says", () => {
    const { look } = cellOf(skin, "Name");
    const inside = isClear(look.wrong.fill) ? skin.paper.ground : look.wrong.fill;
    expect(contrast(look.wrong.ink, inside)).toBeGreaterThan(4.5);
    expect(contrast(skin.paper.hint, inside)).toBeGreaterThan(4.5);
  });
});

it("says the same to the browser, for the field itself and for one in a box of its own", () => {
  const skin = withoutNames(bones);
  const sheet = colors(prepare(Page, "Home", skin));
  const [name, say, mute] = ["Name", "Say", "Mute"].map((one) => cellOf(skin, one)) as [
    ...[Cell, Cell, Cell],
  ];
  const says = ({ look: { wrong } }: Cell): string =>
    `box-shadow:inset 0 0 0 ${wrong.line}px ${css(wrong.edge)}`;
  expect(sheet).toContain(
    `.b${name.id}[aria-invalid=true]{background:${css(name.look.wrong.fill)};color:${css(name.look.wrong.ink)};${says(name)}}`,
  );
  expect(sheet).toContain(`.b${say.id}:has(>[aria-invalid=true]){`);
  expect(sheet).toContain(`.b${mute.id}[aria-invalid=true]::before{${says(mute)}}`);
  // When nobody can use it either, that's what one sees.
  const order = ["[aria-invalid=true]{", ":is(:disabled,[aria-disabled=true]){"].map((one) =>
    sheet.indexOf(`.b${name.id}${one}`),
  );
  expect(order[0]).toBeGreaterThan(0);
  expect(order[1]).toBeGreaterThan(order[0] ?? 0);
});

it("is thicker than any edge that a look has at rest", () => {
  const thick: Skin = {
    ...bones,
    kinds: { ...bones.kinds, field: { ...bones.kinds.field, line: 3 } },
  };
  expect(cellOf(thick, "Name").look).toMatchObject({ line: 3, wrong: { line: 4 } });
});

it("is an outline where a browser shows no shadows, as with a contrast theme", () => {
  const sheet = inContrast(prepare(Page, "Home", withoutNames(bones)));
  const [name, say] = ["Name", "Say"].map((one) => cellOf(bones, one).id);
  expect(sheet).toContain(
    `.b${name}[aria-invalid=true]:not(:focus-visible){outline:3px solid CanvasText`,
  );
  expect(sheet).toContain(
    `.b${say}:has(>[aria-invalid=true]):not(:focus-visible){outline:3px solid CanvasText`,
  );
  expect(sheet).toContain("[role=switch][aria-invalid=true]::before{outline:3px solid CanvasText");
});

describe("in a look with more than flat colors", () => {
  const { paper, words } = asLook(bones);
  const [WHITE, RED, GRAY] = [0xffffffff, 0xc00000ff, 0x808080ff];
  const own = { line: 1, fill: WHITE, edge: GRAY };
  const skin = dress(Page, {
    ...{ name: "x", words, paper: { ...paper, alarm: RED }, behind: { fill: WHITE } },
    kinds: {
      field: { ...own, hover: { fill: GRAY, ms: 100 } },
      toggle: { ...own, on: { fill: GRAY }, hover: { edge: WHITE, ms: 100 } },
    },
  });
  const go = (): void => undefined;
  const valuesOf = (wrong: boolean, on = false): unknown =>
    fill(Page, "Home", {
      Name: { value: "", onType: go, wrong },
      Mute: { on, onToggle: go, wrong },
      ...{ Say: { value: "", onType: go }, Deep: { value: "", onType: go } },
    }).values;
  /** The edge of a box, and how thick it is, as the engine draws it at this time. */
  const seenAt = (tailor: Tailor, page: ReturnType<typeof layPage>, name: string, time: number) => {
    const shapes = new Shapes();
    const [{ part }, cell] = [page, page.find(name)];
    tailor.begin(time, false);
    tailor.open(part);
    const place = { x: 0, y: 0, wide: 60, high: 40 };
    if (name === "Mute") {
      tailor.toggle(part, cell, { track: place, knob: place }, shapes);
    } else {
      tailor.box(part, cell, place, shapes);
    }
    const first = Array.from({ length: shapes.count }, (_, k) => k).find(
      (k) => ![MORE, GROUND].includes(kindOf(shapes, k)),
    );
    const all = read(shapes, first ?? 0);
    return { fill: all[0], edge: all[3], line: all[LINE] };
  };
  const pageWith = (wrong: boolean, on?: boolean): ReturnType<typeof layPage> =>
    layPage(Page, "Home", { wide: 400, high: 800 }, { skin, values: valuesOf(wrong, on) });

  it("has that edge under the mouse as well", () => {
    const [page, tailor] = [pageWith(true), new Tailor(skin.paper)];
    tailor.touch([{ part: page.part, at: page.find("Name").at }], undefined);
    expect(seenAt(tailor, page, "Name", 0)).toEqual({ fill: WHITE, edge: RED, line: 2 });
    const fine = pageWith(false);
    expect(seenAt(new Tailor(skin.paper), fine, "Name", 0)).toMatchObject({ edge: GRAY, line: 1 });
  });
  it("lets a switch look on or off all the same, and its edge gets thicker on its way there", () => {
    const see = (wrong: boolean, on: boolean): object =>
      seenAt(new Tailor(skin.paper), pageWith(wrong, on), "Mute", 0);
    expect(see(false, false)).toEqual({ fill: WHITE, edge: GRAY, line: 1 });
    expect(see(false, true)).toEqual({ fill: GRAY, edge: GRAY, line: 1 });
    expect(see(true, false)).toEqual({ fill: WHITE, edge: RED, line: 2 });
    expect(see(true, true)).toEqual({ fill: GRAY, edge: RED, line: 2 });
    const [page, tailor] = [pageWith(false), new Tailor(skin.paper)];
    expect(seenAt(tailor, page, "Mute", 0)).toMatchObject({ line: 1 });
    take(page.part, valuesOf(true));
    expect(seenAt(tailor, page, "Mute", 1000)).toMatchObject({ line: 1, edge: GRAY });
    const { line = 0 } = seenAt(tailor, page, "Mute", 1050);
    expect(line).toBeGreaterThan(1);
    expect(line).toBeLessThan(2);
    expect(seenAt(tailor, page, "Mute", 1100)).toMatchObject({ line: 2, edge: RED });
  });
  it("says so in the style sheet, after the mouse and before what nobody can use", () => {
    const { id } = cellOf(skin, "Name");
    const sheet = colors(prepare(Page, "Home", skin));
    const places = [":hover", "[aria-invalid=true]", ":is(:disabled"].map((when) =>
      sheet.indexOf(`.b${id}:where(${when}`),
    );
    expect(places.every((at) => at > 0)).toBe(true);
    expect([...places].sort((one, other) => one - other)).toEqual(places);
    expect(sheet).toMatch(
      new RegExp(`\\.b${id}:where\\(\\[aria-invalid=true\\]\\)\\{[^}]*inset 0 0 0 2px #c00000ff`),
    );
  });
});
