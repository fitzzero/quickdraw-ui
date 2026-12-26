import { expect, it } from "vitest";
import { writeText } from "#bones/text";
import { cut } from "#board/cut";
import { layFirst, pageOf } from "#board/fixture";
import type { Laid } from "#board/lay";
import type { Reading } from "#board/reading";
import type { Point } from "#board/rect";

type Line = readonly [from: Point, to: Point];
const cutAt = (laid: Laid, [from, to]: Line): Reading | undefined =>
  cut(laid, { from, to, slack: 10 });
const phone = (text = ""): Laid => pageOf(`Page: screen, 390 x 844\n${text}`);
/** The page after one line, without its first line. */
const after = (laid: Laid, line: Line): string =>
  writeText(cutAt(laid, line)?.after.tree ?? { boxes: [], arrows: [] })
    .split("\n")
    .slice(1)
    .join("\n");

it("makes the frame of an app out of five lines", () => {
  const lines: readonly Line[] = [
    [
      [290, 6],
      [284, 795],
    ],
    [
      [300, 96],
      [1275, 90],
    ],
    [
      [980, 100],
      [986, 790],
    ],
    [
      [300, 720],
      [970, 716],
    ],
    // An empty part of a row is cut into two parts of that row, and not into two parts of its own.
    [
      [100, 10],
      [98, 790],
    ],
  ];
  const laid = lines.reduce(
    (now, line) => layFirst(cutAt(now, line)?.after.tree ?? now.tree),
    pageOf("Page: screen, 1280 x 800"),
  );
  expect(writeText(laid.tree)).toBe(`Page: screen, 1280 x 800, row
  Left: 84 wide
  Right 3: 180 wide
  Right: rest
    Top: 64 high
    Bottom: row, rest
      Left 2: rest
        Top 2: rest
        Bottom 2: 32 high
      Right 2: 256 wide
`);
});

it("cuts where the line is", () => {
  const got = cutAt(phone(), [
    [4, 200],
    [380, 204],
  ]);
  // Both parts stand 10 pixels apart, with the line in the middle.
  expect(got?.rect).toEqual({ x: 12, y: 12, wide: 366, high: 184 });
  expect(got?.box).toBe("Page.Top");
});

it("makes a box of the side on which there is nothing", () => {
  const title = `  Title: title "Hi"\n`;
  const [far, near]: readonly Line[] = [
    [
      [0, 400],
      [390, 404],
    ],
    [
      [0, 46],
      [390, 44],
    ],
  ];
  expect(after(phone(title), far as Line)).toBe(`${title}  Bottom: 424 high, bottom\n`);
  expect(after(phone(title), near as Line)).toBe(`${title}  Bottom: rest\n`);
});

it("puts those on each side into a box together", () => {
  const laid = phone(`  Title: title "Hi"
  Main: rest
  Bar: 60 high
`);
  const line: Line = [
    [0, 46],
    [390, 44],
  ];
  expect(after(laid, line)).toBe(`  Title: title "Hi"
  Bottom: rest
    Main: rest
    Bar: 60 high
`);
});

it("keeps those together that go the other way", () => {
  const laid = pageOf(`Page: screen, 390 x 844
  Card: 200 high
    Name: title "Ada"
    Bio: text "Likes to swim"`);
  const line: Line = [
    [100, 14],
    [104, 208],
  ];
  expect(after(laid, line)).toBe(`  Card: 200 high, row
    Left: 72 wide
    Column: rest
      Name: title "Ada"
      Bio: text "Likes to swim"
`);
});

it("cuts for the state that is shown, or the others would be gone", () => {
  const list = phone(`  List: rest
    First: 100 high, only in full
    Hint: text "Nothing yet", only in empty
`);
  const line: Line = [
    [14, 400],
    [380, 402],
  ];
  expect(after(list, line)).toBe(`  List: rest
    First: 100 high, only in full
    Hint: text "Nothing yet", only in empty
    Bottom: 412 high, bottom, only in full
`);
});

it("cuts nothing when it doesn't go across, and nothing that is in two parts already", () => {
  const short: Line = [
    [40, 400],
    [200, 402],
  ];
  expect(cutAt(phone(), short)).toBeUndefined();
  const across: Line = [
    [10, 400],
    [380, 402],
  ];
  expect(cutAt(phone("  One: 384 high\n  Two: rest"), across)).toBeUndefined();
  // What scrolls has no end that one could divide. But the page around it has.
  expect(after(phone("  List: rest, scrolls"), across)).toBe(
    "  Top: 384 high\n  List: rest, scrolls\n",
  );
});
