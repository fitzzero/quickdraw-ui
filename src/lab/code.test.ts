import { expect, it } from "vitest";
import type { Asked } from "#lab/address";
import { saidIn } from "#lab/code";
import { readText, writeText } from "#bones/text";

const { tree } = readText(`Shop: screen
  Head: row
    Close: button "✕"
    Title: title "The lamp shop"
    Bag: button, on
  Search: field "What for?"
  Lamp: many
    Name: text
    Sold: text "3", example
    Mute: switch "Tell me", disabled
`);
const said = (how: Partial<Pick<Asked, "words" | "buttons">>): string =>
  writeText(saidIn(tree, { words: "drawn", buttons: "drawn", ...how }));
it("says all words twice, or only the first of them, but leaves signs alone", () => {
  expect(said({ words: "long" })).toBe(`Shop: screen
  Head: row
    Close: button "✕"
    Title: title "The lamp shop The lamp shop"
    Bag: button "Bag Bag", on
  Search: field "What for? What for?"
  Lamp: many
    Name: text "Name Name"
    Sold: text "3 3", example
    Mute: switch "Tell me Tell me", disabled
`);
  expect(said({ words: "short" })).toMatch(/Title: title "The"\n.*\n {2}Search: field "What"/);
});
it("turns on, turns off or takes away all that somebody can press", () => {
  expect(said({ buttons: "on" }).match(/, on\b/g)).toHaveLength(3);
  expect(said({ buttons: "off" })).not.toMatch(/, on\b/);
  expect(said({ buttons: "disabled" }).match(/, disabled\b/g)).toHaveLength(4);
});
it("stays the same drawing when code has nothing to say", () => {
  expect(saidIn(tree, { words: "drawn", buttons: "drawn" })).toBe(tree);
});
