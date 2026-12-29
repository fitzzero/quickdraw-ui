// One press makes a part out of a box, another one lets other pages show it, and one goes from there to all of them.
import { expect, it } from "vitest";
import { asNotes } from "#board/fixture";
import { type Moment, momentAt, type Step, stepsOf } from "#board/walk";
import { writeText } from "#bones/text";
import { Question } from "#web/board/asked";
import { surfaceWith } from "#web/board/fixture";
import { asPart, makeParts, pressAsPart } from "#web/board/parts";
import { rectOn, type Sheet } from "#web/board/sheets";
import type { Asked, Surface } from "#web/board/surface";
import { goToPart, partOfPicked, saysUses, usesOf } from "#web/board/uses";

const TEXT = `Home: screen, 390 x 844
  Card: row
    Who: text "Ada"
    Go: button
  Foot: 40 high
Shop: screen, 390 x 844
  Card: row, 300 wide
    Who: text "Ada"
    Go: button
Cart: screen, 390 x 844
  Person: row, right
    Who: text "Ada"
    Go: button
`;
const PLACES = { Home: [0, 0], Shop: [600, 0], Cart: [1200, 0] } as const;
interface Opened {
  readonly surface: Surface;
  /** What the board asks right now. */
  readonly asked: () => Asked | undefined;
  readonly said: string[];
}
function open(text = TEXT, notes: Parameters<typeof surfaceWith>[2] = []): Opened {
  const surface = surfaceWith(text, PLACES, notes);
  let asked: Asked | undefined;
  const question = new Question((one) => {
    asked = one;
  });
  const said: string[] = [];
  Object.assign(surface.ears, {
    ask: (find?: () => Asked | undefined) => question.ask(surface, find),
    refresh: () => question.look(),
    say: (what: string) => said.push(what),
  });
  return { surface, said, asked: () => asked };
}
const textOf = ({ copy }: Surface): string => writeText(copy.shown);

it("makes a part, keeps the box selected, and lets the others show it with one more press", () => {
  const { surface, asked } = open();
  const before = textOf(surface);
  surface.pick("Home.Card");
  expect(asPart(surface)?.says).toBe("Make a part");
  pressAsPart(surface);
  expect(textOf(surface)).toContain("Home: screen, 390 x 844\n  Card: same as Card\n");
  expect(surface.names).toEqual(["Home.Card"]);
  // It lies below all pages, with a heading.
  const [x = 0, y = 0] = surface.copy.places.get("Card") ?? [];
  expect(x).toBe(0);
  expect(y).toBeGreaterThan(844);
  expect([...surface.copy.notes.values()].map(({ says }) => says)).toEqual(["Parts"]);
  expect(asked()).toMatchObject({
    says: "The same is on 2 other pages.",
    does: "Show the part there, too",
    paths: ["Shop.Card", "Cart.Person"],
  });
  const middle = textOf(surface);
  asked()?.onPress();
  expect(textOf(surface)).toBe(`Home: screen, 390 x 844
  Card: same as Card
  Foot: 40 high

Shop: screen, 390 x 844
  Card: same as Card, 300 wide

Cart: screen, 390 x 844
  Person: same as Card, right
Card: row
  Who: text "Ada"
  Go: button
`);
  expect(asked()).toBeUndefined();
  // Each press is one stroke.
  surface.undo();
  expect(textOf(surface)).toBe(middle);
  surface.undo();
  expect(textOf(surface)).toBe(before);
  expect(surface.copy.notes.size).toBe(0);
  expect(surface.copy.places.has("Card")).toBe(false);
});

it("puts the next one below it, and never asks when nobody else has the same", () => {
  const { surface, asked } = open();
  surface.pick("Home.Card");
  makeParts(surface);
  surface.pick("Home.Foot");
  expect(asked()).toBeUndefined();
  makeParts(surface);
  expect(asked()).toBeUndefined();
  const [card, foot] = ["Card", "Foot"].map((name) => surface.copy.places.get(name) ?? [0, 0]);
  expect(foot?.[0]).toBe(card?.[0]);
  // As large as on its page, so that's how far away the next one is.
  const { wide, high } = rectOn(surface.sheetNamed("Card") as Sheet);
  expect(wide).toBe(366);
  expect(foot?.[1]).toBe((card?.[1] ?? 0) + high + 110);
  expect(surface.copy.notes.size).toBe(1);
});

it("does it for several at once, and shows a part that says the same already", () => {
  const { surface, asked, said } = open(`Home: screen, 390 x 844
  Ada: row
    Who: text "Name"
  Ben: row, 80 high
    Who: text "Name"
  Foot: row
    Go: button
Shop: screen, 390 x 844
  Cleo: row
    Who: text "Name"
`);
  surface.take(["Home.Ada", "Home.Ben", "Home.Foot"]);
  expect(asPart(surface)?.says).toBe("Make parts");
  makeParts(surface);
  expect(surface.names).toEqual(["Home.Ada", "Home.Ben", "Home.Foot"]);
  expect(surface.copy.shown.boxes.map(({ name }) => name)).toEqual(["Home", "Shop", "Ada", "Foot"]);
  expect(asked()).toMatchObject({ paths: ["Shop.Cleo"], does: "Show the parts there, too" });
  expect(said).toEqual([]);
  surface.pick("Shop.Cleo");
  makeParts(surface);
  expect(said).toEqual([`"Ada" says the same already, so this shows that one now.`]);
  expect(textOf(surface)).toContain("Shop: screen, 390 x 844\n  Cleo: same as Ada\n");
  expect(surface.copy.shown.boxes).toHaveLength(4);
});

it("leaves a box in its page when a menu at a button in there would go elsewhere, and says why", () => {
  const { surface, asked, said } = open(`Home: screen, 390 x 844
  First: same as Home.Second
  Second: row
    More: button
  Menu: over Home, below More
    Leave: button
  Foot: row
    Go: button
`);
  const before = textOf(surface);
  surface.pick("Home.Second");
  makeParts(surface);
  const WHY =
    '"Second" stays in its page. Something stands at a box in there, and the page shows that box twice.';
  expect([textOf(surface), said, asked()]).toEqual([before, [WHY], undefined]);
  // The others are parts all the same.
  surface.take(["Home.Second", "Home.Foot"]);
  makeParts(surface);
  expect(said).toEqual([WHY, WHY]);
  expect(textOf(surface)).toContain("  Foot: same as Foot\n");
});

it("leaves a page as it is while somebody else is at work in it, and asks once more for that one", () => {
  const { surface, asked, said } = open();
  surface.pick("Home.Card");
  makeParts(surface);
  surface.whyHeld = (path) => (path === "Shop.Card" ? "Ben is typing in Who right now" : undefined);
  asked()?.onPress();
  expect(textOf(surface)).toContain("Person: same as Card");
  expect(textOf(surface)).toContain("Shop: screen, 390 x 844\n  Card: 300 wide, row\n");
  expect(said).toEqual([`Ben is typing in Who right now, so "Shop" stays as it is.`]);
  expect(asked()?.paths).toEqual(["Shop.Card"]);
});

it("asks only for as long as it's true, and what one goes on with is over with it", () => {
  const { surface, asked } = open();
  surface.pick("Home.Card");
  makeParts(surface);
  // Somebody else changes one of them.
  surface.make([{ do: "set", box: "Cart.Person.Who", facts: { words: "Ben" } }]);
  expect(asked(), "something else has been drawn").toBeUndefined();
  surface.undo();
  surface.pick("Home.Card");
  expect(asked()).toBeUndefined();
});

it("takes along what somebody has said at a box that is in the part now", () => {
  const { surface, asked } = open(TEXT, [
    { id: "a", says: "Why Ada?", on: "Home.Card.Who" },
    { id: "b", says: "Larger", on: "Shop.Card.Go" },
    { id: "c", says: "Too far right", on: "Cart.Person" },
  ]);
  const on = (): unknown => {
    const all = [...surface.copy.notes.values()].filter(({ on: at }) => at !== undefined);
    return Object.fromEntries(all.map(({ says, on: at }) => [says, at]));
  };
  surface.pick("Home.Card");
  makeParts(surface);
  expect(on()).toEqual({
    "Why Ada?": "Card.Who",
    Larger: "Shop.Card.Go",
    "Too far right": "Cart.Person",
  });
  asked()?.onPress();
  expect(on()).toEqual({
    "Why Ada?": "Card.Who",
    Larger: "Card.Go",
    "Too far right": "Cart.Person",
  });
});

it("leaves a step at the box on its page, and at the arrows that begin or end there", () => {
  const arrows = `
Home.Card.Go -> Shop: opens
Home.Foot -> Home.Card: shows
Home.Card -> Cart: goes`;
  const steps: readonly Step[] = [
    { id: "a", n: 1, says: "A card.", shows: ["Home.Card"], looks: ["Home"] },
    { id: "b", n: 2, says: "A button.", shows: ["Home.Card.Go"], looks: ["Home.Card"] },
    { id: "c", n: 3, says: "Leads on.", shows: ["Home.Card.Go -> Shop", "Home.Foot -> Home.Card"] },
    { id: "d", n: 4, says: "And on.", shows: ["Home.Card -> Cart"], looks: [""] },
    { id: "e", n: 5, says: "Another one.", looks: ["Shop.Card.Go"] },
  ];
  const { surface } = open(TEXT + arrows, asNotes(steps));
  const now = (): readonly Step[] => stepsOf(surface.copy.notes.values());
  const momentOf = (k: number): Moment => momentAt(surface.copy.shown, now(), k);
  surface.pick("Home.Card");
  makeParts(surface);
  expect(textOf(surface)).toContain("Card: same as Card");
  expect(now().map(({ shows, looks }) => [shows, looks])).toEqual([
    [["Home.Card"], ["Home"]],
    [["Home.Card.Go"], ["Home.Card"]],
    // An arrow begins in the part now, and one that comes from elsewhere still leads to the old place.
    [["Card.Go -> Shop", "Home.Foot -> Home.Card"], undefined],
    [["Card -> Cart"], [""]],
    [undefined, ["Shop.Card.Go"]],
  ]);
  // All of that is on the board.
  expect([0, 1, 2, 3, 4].map((k) => momentOf(k).news.length)).toEqual([1, 1, 2, 1, 0]);
  expect(momentOf(1).looks).toEqual(["Home.Card"]);
  surface.undo();
  expect(now()).toEqual(steps);
});

it("goes from a box to its part, and from there to each page that shows it", () => {
  const { surface, asked } = open();
  surface.pick("Home.Card");
  makeParts(surface);
  asked()?.onPress();
  expect(partOfPicked(surface)).toBe("Card");
  goToPart(surface);
  expect(surface.picked).toBe("Card");
  expect(usesOf(surface, "Card")).toEqual(["Home.Card", "Shop.Card", "Cart.Person"]);
  expect(asPart(surface)?.says).toBe("On 3 pages");
  const seen = [1, 2, 3, 4].map(() => {
    pressAsPart(surface);
    expect(surface.picked, "the part stays selected").toBe("Card");
    return `${surface.visited}: ${saysUses(surface)}`;
  });
  expect(seen).toEqual([
    "Home.Card: Home, 1 of 3",
    "Shop.Card: Shop, 2 of 3",
    "Cart.Person: Cart, 3 of 3",
    "Home.Card: Home, 1 of 3",
  ]);
  surface.pick("Home");
  expect(surface.visited).toBeUndefined();
  // A page is no part, and neither is one that nobody shows.
  expect(asPart(surface)).toBeUndefined();
});

it("shows a use in a dialog, too, and through another part", () => {
  const { surface } = open(`Home: screen, 390 x 844
  Ask: over Home, middle, 300 wide
    Face: same as Face
Shop: screen, 390 x 844
  Bar: same as Bar
Cart: screen, 390 x 844
Bar: row
  Face: same as Face
Face: 40 x 40
`);
  surface.pick("Face");
  expect(saysUses(surface)).toBe("On 2 pages");
  pressAsPart(surface);
  expect(surface.visited).toBe("Home.Ask.Face");
  // The dialog is open for as long as one looks at it.
  expect(surface.looks.over).toBe("Home.Ask");
  pressAsPart(surface);
  expect(surface.visited).toBe("Shop.Bar");
  expect(surface.looks.over).toBeUndefined();
});

it("leads to where one can change it, also from a box that shows another page's box", () => {
  const { surface } = open(`Home: screen, 390 x 844
  Bar: same as Bar, 300 wide
Shop: screen, 390 x 844
  Bar: same as Home.Bar
Cart: screen, 390 x 844
Bar: row
  Go: button
`);
  surface.pick("Shop.Bar");
  expect(partOfPicked(surface)).toBe("Bar");
  goToPart(surface);
  expect(surface.picked).toBe("Bar");
  expect(usesOf(surface, "Bar")).toEqual(["Home.Bar", "Shop.Bar"]);
});

it("keeps no ring around a box that somebody has visited, once it doesn't show the part any more", () => {
  const { surface, asked } = open();
  surface.pick("Shop.Card");
  makeParts(surface);
  asked()?.onPress();
  goToPart(surface);
  [1, 2].forEach(() => pressAsPart(surface));
  expect(surface.visited).toBe("Shop.Card");
  // The others have their own again, and this one still shows the part.
  surface.undo();
  expect(surface.visited).toBe("Shop.Card");
  surface.undo();
  expect(surface.visited).toBeUndefined();
  expect(textOf(surface)).not.toContain("same as");
  // Or somebody else gives it something of its own.
  surface.pick("Home.Card");
  makeParts(surface);
  goToPart(surface);
  pressAsPart(surface);
  expect(surface.visited).toBe("Home.Card");
  surface.make([{ do: "set", box: "Home.Card", facts: {}, not: ["same"] }]);
  expect(surface.visited).toBeUndefined();
});
