import { test } from "playwright/test";
import { Board, quiet } from "./board";

const S = "/tmp/claude-1001/-workspaces-repo/23b50e47-94f8-8c34-aa94-d500ecf0f832/scratchpad/shots";
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
const TEXT = `Home: screen, 390 x 844
  "Welcome": title
  List: rest, scrolls
    Card: 90 high, many
    Card 2: 90 high
    Card 3: 90 high

Shop: screen, 390 x 844
  "Shop": title
  "Buy": button

Cart: screen, 390 x 844
  "Cart": title

Me: screen, 390 x 844
  "Me": title

Shop.Buy -> Cart: goes there
`;
const PLACES = { Home: [0, 0], Shop: [550, 40], Cart: [1100, -60], Me: [0, 1100] } as const;
const NOTES = [{ id: "s1", says: "1 Buy", at: [-260, 0] as const }, { id: "s2", says: "Everyone starts here", at: [560, 1100] as const }];

test("look", async ({ page }) => {
  const board = await Board.with(page, TEXT, PLACES, true, { notes: NOTES });
  await quiet(page);
  await board.press(await board.spot("Home", 0.5, 0.5));
  await quiet(page);
  await page.screenshot({ path: `${S}/m1-one.png` });
  console.log((await board.names("Selected")).join(" | "));
  const several = board.bar("Selected").getByRole("button", { name: "Several", exact: true });
  const box = await several.boundingBox();
  if (box) {
    await board.press([box.x + box.width / 2, box.y + box.height / 2]);
  }
  await quiet(page);
  await page.screenshot({ path: `${S}/m2-adding.png` });
  console.log((await board.names("Selected")).join(" | "));
  await board.press(await board.spot("Shop", 0.5, 0.5));
  await board.press(await board.spot("Cart", 0.5, 0.5));
  await quiet(page);
  await page.screenshot({ path: `${S}/m3-three.png` });
  console.log((await board.names("Selected")).join(" | "));
  const from = [30, 700] as const;
  await board.down(from);
  await board.move(from, [240, 450]);
  await board.rest();
  await page.screenshot({ path: `${S}/m4-frame.png` });
  await board.up();
  await quiet(page);
  await page.screenshot({ path: `${S}/m5-taken.png` });
  console.log((await board.names("Selected")).join(" | "));
  console.log(board.errors.join("\n"));
});
