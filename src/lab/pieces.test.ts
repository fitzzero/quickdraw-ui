import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { type App, appOf } from "#lab/pieces";
import { readText } from "#bones/text";
import type { Tree } from "#bones/tree";

function read(text: string): Tree {
  const { tree, wrong } = readText(text);
  expect(wrong).toEqual([]);
  return tree;
}
/** "part Sidebar, on Home and Shop", drawing by drawing. */
const says = ({ pieces }: App): readonly string[] =>
  pieces.map(({ file, name, isPart, phone, pages }) => {
    const on = pages.map((one) => one.name).join(" and ");
    const kind = isPart ? "part" : "page";
    return `${file}: ${kind} ${name}${phone ? `, and ${phone}` : ""}${on ? `, on ${on}` : ""}`;
  });

const FRAME = `Frame: screen
  Sidebar: 200 wide
    Home: link
  Menu: over Frame
    Out: button
  Main: rest
`;
it("finds the parts that several pages show, and the pages, each in the drawing that it comes from", () => {
  const app = appOf({
    // The frame is in each of them, because they take it from there. It comes from the smallest one.
    home: read(`${FRAME}
Home: screen
  Side: same as Frame.Sidebar
  Menu: same as Frame.Menu, over Home
  Card: same as Card
Home phone: screen
  Side: same as Frame.Sidebar, over Home phone, left
Card: 200 wide
  Who: text "Ada"
`),
    shop: read(`${FRAME}
Shop: screen
  Side: same as Frame.Sidebar
  Goods: 90 high
Shop phone: screen
  Goods: same as Shop.Goods
`),
    frame: read(FRAME),
  });
  expect(says(app)).toEqual([
    "home: part Card, on Home",
    // The one for a phone is no other page. So this is one page, and what only those two share is no part.
    "home: page Home, and Home phone",
    "shop: page Shop, and Shop phone",
    "frame: part Sidebar, on Frame and Home and Shop",
    "frame: part Menu, on Frame and Home",
    "frame: page Frame",
  ]);
  const keyOf = (words: string): string | undefined => app.called(words)?.key;
  for (const words of ["frame/Frame.Sidebar", "Frame.Sidebar", "frame/Sidebar", "Sidebar"]) {
    expect(keyOf(words)).toBe("frame/Frame.Sidebar");
  }
  expect([keyOf("Home"), keyOf("Goods")]).toEqual(["home/Home", undefined]);
  // Whoever asks in one drawing gets the part from where it's at home.
  expect(app.partAt("shop", "Frame.Sidebar")?.key).toBe("frame/Frame.Sidebar");
  expect(app.partAt("shop", "Shop.Goods")).toBeUndefined();
});
it("says of which page a part is when two of them have the same name", () => {
  const app = appOf({
    app: read(`Home: screen
  Bar: row
    Back: link
Shop: screen
  Bar: row
    Bag: button
Cart: screen
  Bar: same as Home.Bar
Pay: screen
  Bar: same as Shop.Bar
`),
  });
  expect(says(app).slice(0, 2)).toEqual([
    "app: part Home.Bar, on Home and Cart",
    "app: part Shop.Bar, on Shop and Pay",
  ]);
});
it("makes one part of those that a page and the same one for a phone have with one name", () => {
  const app = appOf({
    app: read(`Frame: screen
  Top: row
    Header: row
      Back: link
  Foot: row
    Help: link
  Row: 20 high
  Side
    Row: 20 high
Frame phone: screen
  Header: row
    Open: button
  Foot: row, 90 high
  Row: 20 high
Home: screen
  Header: same as Frame.Top.Header
  One: same as Frame.Row
  Two: same as Frame.Side.Row
Home phone: screen
  Header: same as Frame phone.Header
Shop: screen
  Card: 200 wide
Shop phone: screen
  Header: same as Frame phone.Header
  Foot: same as Frame phone.Foot
  One: same as Frame phone.Row
Cart: screen
  Card: same as Shop.Card
`),
  });
  expect(says(app).filter((one) => one.includes(" part "))).toEqual([
    // One sees it on Shop only on a phone. That's the same page.
    "app: part Header, and Frame phone.Header, on Frame and Home and Shop",
    // A page has two rows, so nobody knows which of them is meant on a phone. And nobody else shows the foot for a desk, so
    // only the one for a phone is a part.
    "app: part Frame.Row, on Frame and Home",
    "app: part Side.Row, on Frame and Home",
    "app: part Foot, on Frame and Shop",
    "app: part Frame phone.Row, on Frame and Shop",
    "app: part Card, on Shop and Cart",
  ]);
  // Both addresses lead to it, and so do the names by which one would tell the two apart.
  for (const path of ["Frame.Top.Header", "Frame phone.Header"]) {
    expect(app.partAt("app", path)?.key).toBe("app/Frame.Top.Header");
  }
  for (const words of ["Header", "Frame.Top.Header", "Frame.Header", "Frame phone.Header"]) {
    expect(app.called(words)?.key).toBe("app/Frame.Top.Header");
    expect(app.called(`app/${words}`)?.key).toBe("app/Frame.Top.Header");
  }
  expect(app.called("Home.Header")).toBeUndefined();
});
it("shows a back end as a whole, and what lies on the board itself also when nobody shows it", () => {
  const app = appOf({
    post: read("Gate: service\nMill\n  Dray: queue\n"),
    parts: read("Card: 200 wide\n  Who: text\n"),
    nothing: read(""),
  });
  expect(says(app)).toEqual(["post: page post", "parts: part Card"]);
  expect(app.pieces[0]?.path).toBeUndefined();
});
it("finds all parts and pages of a whole app", () => {
  const app = appOf({ app: read(readFileSync("src/board/app.txt", "utf8")) });
  expect(app.pieces.filter(({ isPart }) => isPart).length).toBeGreaterThan(10);
  // Its frame has a bar for a desk, and another one for a phone.
  expect(app.called("Bar")).toMatchObject({
    path: "Landing.Column.Bar",
    phone: "Landing phone.Bar",
  });
  expect(app.pieces.filter(({ isPart }) => !isPart)).toHaveLength(13);
});
