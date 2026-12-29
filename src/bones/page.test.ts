import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { change } from "#bones/lines";
import { PAGE } from "#bones/page";
import { readText } from "#bones/text";
import { blocksIn } from "../../scripts/examples";

it("says the same as the page of the language", () => {
  const language = blocksIn(readFileSync("docs/short-text.md", "utf8"));
  // What is in TypeScript there is for an app, and not for an agent.
  const shown = language.flatMap(([word, block]) => (word === "" ? block : []));
  expect(PAGE).toBe(shown.join("\nTo change a drawing, send small changes, one a line:\n\n"));
});

it("shows only changes that work", () => {
  const { tree } = readText(`Toolbar: row
  Save: button, many
Header: row
  Logo: picture
Stats
Explorer
Panel
  Confirm
    Question: title
Shop: screen
`);
  // An example stands at the left, and a remark at the right.
  const [, examples = ""] = PAGE.split("one a line:\n\n");
  const lines = examples.replaceAll(/ {4,}.*$/gm, "");
  const { did, wrong } = change(tree, lines);
  expect(wrong).toEqual([]);
  expect(did.map(({ says }) => says)).toEqual([
    'new "Print": button, in Toolbar, after Save',
    "Save: 120 wide, no longer many",
    "Stats is now in Header, first",
    "Explorer is now called Files",
    "Stats is gone",
    "new arrow Save -> Confirm: opens",
    "the arrow Save -> Confirm is gone",
    "new Totals: row, with 2 boxes in it, in Shop",
    "new Print: button, in Confirm, after Question",
    "Confirm is now at the top level, after Shop",
    "new Confirm: same as Confirm, in Panel",
    "new arrow Save -> Confirm: closes",
  ]);
});
