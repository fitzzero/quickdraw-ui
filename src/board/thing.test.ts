// What a tool makes where somebody presses, and where they pull.
import { expect, it } from "vitest";
import { around, entryAt, nameIn } from "#bones/address";
import { change } from "#bones/change";
import { equal, KINDS } from "#bones/tree";
import { writeText } from "#bones/text";
import { layFirst, pageOf } from "#board/fixture";
import { land } from "#board/land";
import { type Laid, layPage } from "#board/lay";
import type { Point } from "#board/rect";
import { Dice } from "#board/robot";
import { bestAt, pullAround } from "#board/pressed";
import { asks, asThing, type Thing } from "#board/thing";
import { randomTree } from "../../demo/same/random";

const EMPTY = pageOf("Page: screen, 390 x 844");
const LIST = pageOf(`Page: screen, 390 x 844
  Head: title "Your trips"
  Card: 120 high
  "Save": button`);
const BAR = pageOf(`Page: screen, 390 x 844
  Bar: row, 64 high
    "Back": button
    Name: title "Trip", rest`);

const pressed = (laid: Laid, at: Point, thing: Thing): ReturnType<typeof asThing> | undefined => {
  const best = bestAt(laid, at, land(laid, pullAround(laid, at, thing, 9)));
  return best && asThing(laid, best, thing, at);
};
/** The lines that weren't there before, without the room in front of them. */
function news(laid: Laid, at: Point, thing: Thing): string {
  const before = writeText(laid.tree);
  const { after } = pressed(laid, at, thing) ?? {};
  const lines = after ? writeText(after.tree).split("\n") : [];
  return lines.filter((line) => !before.includes(line)).join("\n");
}

it("goes to the side where somebody presses, also when it's as wide as its column at first", () => {
  const card = pageOf(`Page: screen, 390 x 844
  Card: 300 high`);
  for (const [laid, y] of [
    [EMPTY, 420],
    [card, 160],
  ] as const) {
    for (const thing of ["text", "title", "field", "toggle", "button", "link"] as const) {
      const at = [20, 195, 370].map((x) => news(laid, [x, y], thing).split(", ").slice(1).join());
      expect(at, thing).toEqual(["left middle", "middle", "right middle"]);
    }
  }
  // At the top it begins at the left edge anyway, wherever that is.
  expect([20, 195, 370].map((x) => news(EMPTY, [x, 20], "text"))).toEqual(
    Array.from({ length: 3 }, () => "  Text: text"),
  );
});
it("is as large as itself, at the place where somebody presses", () => {
  const [top, middle, low]: readonly Point[] = [
    [40, 20],
    [195, 420],
    [195, 830],
  ];
  const made = (thing: Thing): readonly string[] =>
    [top, middle, low].map((at) => news(EMPTY, at ?? [0, 0], thing).trim());
  expect(made(undefined)).toEqual([
    "Box: 88 high",
    "Box: 366 x 88, middle",
    "Box: 88 high, bottom",
  ]);
  expect(made("text")).toEqual(["Text: text", "Text: text, middle", "Text: text, bottom"]);
  expect(made("button")).toEqual([
    ...["Button: button, left", "Button: button, middle", "Button: button, bottom middle"],
  ]);
  expect(made("field")).toEqual(["Field: field", "Field: field, middle", "Field: field, bottom"]);
  expect(made("picture")).toEqual([
    "Picture: picture, 120 x 120",
    "Picture: picture, 120 x 120, middle",
    "Picture: picture, 120 x 120, bottom middle",
  ]);
});
it("asks what it says or what it's called, unless it's a plain box", () => {
  expect([undefined, ...KINDS].filter((kind) => !asks(kind))).toEqual([undefined]);
});
it("goes into the state that one looks at, right before a box that one sees there", () => {
  const text = `Page: screen, 390 x 844
  List: rest
    Row: 60 high, only in filled
    Hint: text "No chats yet.", only in empty
`;
  const { page, means, tree } = pageOf(text);
  const states = new Map([["Page.List", { is: "empty" }]]);
  const laid = layPage(tree, page.screen, { ...means, states });
  expect(writeText(pressed(laid, [60, 12], "button")?.after.tree ?? tree)).toBe(
    text.replace("    Hint", "    Button: button, left, only in empty\n    Hint"),
  );
});
it("goes between two others, and into a box", () => {
  expect(writeText(pressed(LIST, [60, 43], "text")?.after.tree ?? LIST.tree)).toBe(
    `Page: screen, 390 x 844
  Head: title "Your trips"
  Text: text
  Card: 120 high
  "Save": button
`,
  );
  expect(news(LIST, [60, 80], "field")).toBe("    Field: field");
  // However large it is, it goes where somebody presses.
  for (const thing of [undefined, "picture", "button"] as const) {
    const { box, after } = pressed(LIST, [60, 45], thing) ?? {};
    const names = after?.tree.boxes[0]?.inside?.map(({ name }) => name);
    expect(names).toEqual(["Head", box?.split(".").at(-1), "Card", "Save"]);
  }
  expect(news(LIST, [60, 300], "button")).toBe("  Button: button, left");
});
it("stands beside the others in a row, and no picture is higher than that", () => {
  expect(news(BAR, [370, 20], "button")).toBe("    Button: button");
  expect(news(BAR, [370, 20], "picture")).toBe("    Picture: picture, 52 wide");
  expect(news(BAR, [370, 20], "text")).toBe("    Text: text, left middle");
  expect(news(BAR, [370, 20], undefined)).toBe("    Box: 140 wide");
});
it("stands beside a small box in a column, whatever it is, and the two of them are a row", () => {
  const small = pageOf(`Page: screen, 390 x 844
  Head: title "Your trips"
  Face: picture, 120 x 120
  "Save": button, right`);
  const kinds = [undefined, "text", "button", "title", "field", "picture", "toggle"] as const;
  for (const thing of kinds) {
    // Right of the picture, and left of the button.
    for (const [at, order] of [
      [
        [200, 110],
        ["Face", "new"],
      ],
      [
        [330, 60],
        ["Face", "new"],
      ],
      [
        [150, 200],
        ["new", "Save"],
      ],
    ] as const) {
      const { box = "", after } = pressed(small, at, thing) ?? {};
      const row = entryAt(after?.tree ?? small.tree, around(box))?.box;
      const names = row?.inside?.map(({ name }) => (name === nameIn(box) ? "new" : name));
      expect([row?.row, names], `${thing} at ${at.join()}`).toEqual([true, order]);
    }
  }
  // Between the two, it's a line of its own.
  expect(news(small, [200, 176], "text")).toBe("  Text: text");
});
it("keeps the width that somebody pulls, and words are as high as they need", () => {
  const pull = { from: [40, 100], to: [200, 190], slack: 9 } as const;
  const lineOf = (thing: Thing): string => {
    const [best] = land(EMPTY, pull);
    const { after } = (best && asThing(EMPTY, best, thing)) ?? {};
    return after ? (writeText(after.tree).split("\n")[1]?.trim() ?? "") : "";
  };
  expect(lineOf(undefined)).toBe("Box: 160 x 92");
  expect(lineOf("button")).toBe("Button: button, 160 wide");
  expect(lineOf("picture")).toBe("Picture: picture, 160 x 92");
});
it("can be done as it says, on any page and with any kind", () => {
  const dice = new Dice(77);
  for (let seed = 1; seed <= 250; seed++) {
    const laid = layFirst(randomTree(seed));
    const at: Point = [dice.from(0, 390), dice.from(0, laid.part.h[0] ?? 0)];
    const thing = dice.pick([undefined, ...KINDS.filter((kind) => kind !== "screen")]);
    const made = pressed(laid, at, thing);
    if (made) {
      const { tree, wrong } = change(laid.tree, made.changes);
      expect(wrong).toEqual([]);
      expect(equal(tree, made.after.tree)).toBe(true);
      expect(made.rect.wide * made.rect.high, `${seed} ${thing}`).toBeGreaterThan(0);
    }
  }
});
