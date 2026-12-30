// Words in a button, a link or a row have its ink while that is on or off, in the picture of the engine and in the style sheet.
import { describe, expect, it } from "vitest";
import { button, column, drawing, link, row, screen, text, title } from "#draw/index";
import { layPage } from "#engine/fixture";
import type { Part } from "#engine/given";
import { drawPart, newDrawn, type Pen } from "#engine/part";
import { asLook, dress } from "#flesh/dress";
import { bones } from "#skin/bones";
import { contrast } from "#skin/fixture";
import { type Color, inDark, inLight, lookOf, type Skin } from "#skin/skin";
import { colors } from "#twin/colors";

const Page = drawing({
  Home: screen({
    Plain: button.row({ Ada: text("Ada") }),
    Chosen: button.row.on({ Ben: title("Ben"), Row: row({ Deep: text("Deep") }) }),
    Gone: button.row.disabled({ Cleo: text("Cleo"), Own: text("Own") }),
    Way: link.row.on({ Where: text("Where") }),
    Holder: button.row.on({ Card: column({ Inner: text("Inner") }) }),
    Person: row.many({ Name: text }),
  }),
});
const OWN = 0x123456ff;
const boxes = { "Home.Gone.Own": { ink: OWN } } as const;
const nothing = (): void => undefined;
const values = {
  ...{ Plain: nothing, Chosen: nothing, Way: "/way", Holder: nothing },
  Person: {
    items: [0, 1],
    row: (id: number) => ({ Name: `Person ${id}`, on: id === 1, onPress: nothing }),
    shared: undefined,
  },
};
/** The ink of all words in a part, by the name of their box. */
function inksOf(part: Part, skin: Skin, pressed = -1): Readonly<Record<string, Color>> {
  const inks: Record<string, Color> = {};
  const pen: Pen = {
    write: (_part, { box }, ink) => {
      inks[box.name] = ink;
    },
    name: nothing,
    begin: nothing,
    oldest: () => 0,
    gone: () => 0,
    dresser: skin.flesh?.newDresser(skin.paper),
  };
  drawPart(part, skin.paper, pen, newDrawn(), pressed);
  return inks;
}
const lay = (skin: Skin): ReturnType<typeof layPage> =>
  layPage(Page, "Home", { wide: 400, high: 800 }, { skin, values });

const start = asLook(inLight(bones));
const dressed = dress(Page, {
  ...{ ...start, name: "x", behind: { fill: 0xf4f1eaff }, boxes },
  kinds: {
    ...start.kinds,
    text: { fill: 0, ink: 0x5c6470ff },
    button: {
      fill: 0xffffffff,
      on: { fill: 0x0b6b4bff, ink: 0xf6fcf9ff },
      off: { ink: 0x767676ff },
    },
  },
  many: { fill: 0xffffffff, on: { fill: 0x3b2a4dff, ink: 0xffd9a0ff } },
});
const SKINS: readonly (readonly [string, Skin])[] = [
  ["the bones by day", { ...inLight(bones), boxes }],
  ["the bones at night", { ...inDark(bones), boxes }],
  ["a look", dressed],
];

describe.each(SKINS)("in %s", (_name, skin) => {
  const { part, find, rowsAt } = lay(skin);
  const lookFrom = (name: string): ReturnType<typeof lookOf> => find(name).look;

  it("the engine writes them in that ink", () => {
    const inks = inksOf(part, skin);
    expect(inks).toMatchObject({
      Ada: lookFrom("Ada").ink,
      Ben: lookFrom("Chosen").on.ink,
      // A row without a name shows nothing itself, so one sees the button behind these.
      Deep: lookFrom("Chosen").on.ink,
      Cleo: lookFrom("Gone").off.ink,
      Own: OWN,
      Where: lookFrom("Way").on.ink,
      Inner: lookFrom("Inner").ink,
    });
    expect(contrast(inks["Ben"] ?? 0, lookFrom("Chosen").on.fill)).toBeGreaterThan(4.5);
    expect(contrast(inks["Inner"] ?? 0, lookFrom("Card").fill)).toBeGreaterThan(4.5);
  });

  it("the engine does so in a row that somebody has chosen, and in no other one", () => {
    const at = part.list.cells.find(({ box, rows }) => box.name === "Person" && rows)?.at ?? -1;
    const [one, other] = rowsAt(part, at) as [Part, Part];
    const [first, name] = one.list.cells;
    expect(name?.inkFrom).toBe(0);
    expect(inksOf(one, skin)["Name"]).toBe(name?.look.ink);
    expect(inksOf(other, skin)["Name"]).toBe(first?.look.on.ink);
  });

  it("the style sheet says the same", () => {
    const sheet = colors(part.list as Parameters<typeof colors>[0]);
    const ruleFor = (from: string, name: string): string | undefined =>
      sheet
        .replaceAll("}", "}\n")
        .split("\n")
        .find(
          (one) => one.startsWith(`.b${find(from).id}:is(`) && one.includes(` .b${find(name).id}{`),
        );
    const isFlat = skin.flesh === undefined;
    const held = isFlat ? ",:active" : "";
    expect(ruleFor("Chosen", "Ben")).toContain(
      `:is([aria-pressed=true],:disabled${held}) .b${find("Ben").id}{color:inherit}`,
    );
    // A link says so with another word.
    expect(ruleFor("Way", "Where")).toContain(`:is([aria-current],[aria-disabled=true]${held})`);
    expect(ruleFor("Gone", "Cleo")).toBeDefined();
    expect(ruleFor("Gone", "Own")).toBeUndefined();
    expect(ruleFor("Holder", "Inner")).toBeUndefined();
  });
});

it("in flat colors, words also have the ink of what somebody holds down", () => {
  const skin = inLight(bones);
  const WHITE = 0xffffffff;
  const kinds = { ...skin.kinds, button: { ...skin.kinds.button, ink: WHITE } };
  const own = { ...skin, kinds };
  const { part, find } = lay(own);
  expect(inksOf(part, own)["Ada"]).toBe(skin.paper.ink);
  expect(inksOf(part, own, find("Plain").at)["Ada"]).toBe(WHITE);
});
