// All looks of a part stand beside it on the board. A press on one shows it in the part, with a mouse and with a finger, and
// they follow a hand that is still down.
import { expect, type Page, test } from "playwright/test";
import { Board } from "./board";
import { edit, field, layer, named } from "./editor";
import { colorsAt, expectSame, photoOf } from "./pictures";
import { DESK, PHONE, type Point } from "./several";
import { quiet, wheel } from "./waits";

const TEXT = `Home: screen, 390 x 844
  Side: same as Side
  List: rest
Side: 280 x 600
  Menu: rest
    Home: link
  User: 60 high
    Me: button "Ada", only in signed in
    In: link "Sign in", only in signed out
    Wait: text "One moment", only in loading
`;
const PLACES = { Home: [0, 0], Side: [0, 1000] } as const;
const [WIDE, HIGH] = [280, 600];
/** So many times as large as the part each look is, and all three of them: two in the first line, and one below. */
const SHARE = (HIGH - 44) / 2 / HIGH;
const LOOKS = { "as usual": [0, 0], "signed out": [1, 0], loading: [0, 1] } as const;
type Says = keyof typeof LOOKS;
test.use({ viewport: DESK });

/** Where a look stands in the window: its upper left corner, and how large it is there. */
async function rectOf(board: Board, says: Says) {
  const { x, y, wide } = await board.where("Side");
  const [column, row] = LOOKS[says];
  const zoom = wide / WIDE;
  return {
    x: x + (WIDE + 34 + column * (WIDE * SHARE + 18)) * zoom,
    y: y + row * (HIGH * SHARE + 44) * zoom,
    width: WIDE * SHARE * zoom,
    height: HIGH * SHARE * zoom,
  };
}
const middleOf = async (board: Board, says: Says): Promise<Point> => {
  const { x, y, width, height } = await rectOf(board, says);
  return [x + width / 2, y + height / 2];
};
/** A picture of one of them, without its edge and whatever else lies over the board. */
async function drawnOf(board: Board, says: Says): Promise<Buffer> {
  const { x, y, width, height } = await rectOf(board, says);
  const clip = { x: x + 3, y: y + 3, width: width - 6, height: height - 6 };
  const style = ".bar, .corner, .layer, .popup, .say, .die { opacity: 0 !important }";
  return board.page.screenshot({ clip, style });
}
const pictureOf = async (board: Board, says: Says): Promise<string> =>
  (await drawnOf(board, says)).toString("base64");
/** Whether it's there: right above its lower edge, it has the same color as the part itself. */
async function isThere(board: Board, says: Says): Promise<boolean> {
  const [look, { x, y, wide, high }] = [await rectOf(board, says), await board.where("Side")];
  const all = [
    [look.x + look.width / 2, look.y + look.height - 3],
    [x + wide / 2, y + high - 3],
  ] as const;
  const [one, two] = await colorsAt(
    board.page,
    await board.page.screenshot(),
    all.map(([left, top]) => [Math.round(left), Math.round(top)]),
  );
  return one === two;
}
/** They come a moment after the board. */
async function open(page: Page, isFinger = false): Promise<Board> {
  const board = await Board.with(page, TEXT, PLACES, isFinger);
  await board.look("Side");
  await quiet(page);
  await expect.poll(() => isThere(board, "loading")).toBe(true);
  await board.look("Side");
  await quiet(page);
  return board;
}
/** Which of its three boxes one sees in the part itself. */
async function shown(board: Board): Promise<readonly string[]> {
  const all = ["Me", "In", "Wait"];
  const seen = await Promise.all(all.map((name) => board.isShown(`Side.User.${name}`)));
  return all.filter((_, k) => seen[k]);
}

for (const hand of ["the mouse", "a finger"]) {
  test(`a press on a look with ${hand} shows it in the part, and draws nothing`, async ({
    page,
    browserName,
  }) => {
    const isFinger = hand === "a finger";
    test.skip(isFinger && browserName !== "chromium", "Only Chrome lets a test move a finger");
    if (isFinger) {
      await page.setViewportSize(PHONE);
    }
    const board = await open(page, isFinger);
    const before = await board.kept();
    expect(await shown(board)).toEqual(["Me"]);
    for (const [says, name] of [
      ["signed out", "In"],
      ["loading", "Wait"],
      ["as usual", "Me"],
    ] as const) {
      const at = await middleOf(board, says);
      if (!isFinger) {
        await page.mouse.move(...at);
        await expect(page.locator("canvas").first()).toHaveCSS("cursor", "pointer");
      }
      await board.press(at);
      await expect.poll(() => shown(board)).toEqual([name]);
      // The view can have moved, because the part is selected now. The next look is somewhere else then.
      await quiet(page);
    }
    expect(await board.kept()).toEqual(before);
    expect(board.errors).toEqual([]);
  });
}

test("a page that always shows a part in one state isn't about what one looks at in that part", async ({
  page,
}) => {
  const always = "Welcome: screen, 390 x 844\n  Side: same as Side, as signed out\n";
  const board = await Board.with(page, `${always}${TEXT}`, { ...PLACES, Welcome: [500, 0] });
  /** Which of them one sees on each page. */
  const seen = async (): Promise<readonly string[]> => {
    const all = ["Home", "Welcome"].flatMap((one) =>
      ["Me", "In", "Wait"].map((name) => `${one}.Side.User.${name}`),
    );
    const shownNow = await Promise.all(all.map((path) => board.isShown(path)));
    return all.filter((_, k) => shownNow[k]);
  };
  await expect.poll(seen).toEqual(["Home.Side.User.Me", "Welcome.Side.User.In"]);
  await board.look("Side");
  await quiet(page);
  await expect.poll(() => isThere(board, "loading")).toBe(true);
  await board.press(await middleOf(board, "loading"));
  await expect.poll(seen).toEqual(["Home.Side.User.Wait", "Welcome.Side.User.In"]);
  expect(board.errors).toEqual([]);
});

for (const hand of ["the mouse", "a finger"]) {
  test(`a look that ${hand} pulls into a page is there from then on, and gone with one undo`, async ({
    page,
    browserName,
  }) => {
    const isFinger = hand === "a finger";
    test.skip(isFinger && browserName !== "chromium", "Only Chrome lets a test move a finger");
    const text = `Welcome: screen, 390 x 844\n  Hello: title\n${TEXT.slice(TEXT.indexOf("Side: 280"))}`;
    const board = await Board.with(page, text, { Side: [0, 0], Welcome: [760, 0] }, isFinger);
    await quiet(page);
    await expect.poll(() => isThere(board, "signed out")).toBe(true);
    const before = await board.kept();
    const from = await middleOf(board, "signed out");
    if (!isFinger) {
      await page.mouse.move(...from);
      await expect(board.part("tip")).toContainText("puts it into a page");
    }
    await board.down(from);
    const to = await board.spot("Welcome", 0.5, 0.6);
    await board.move(from, to);
    // Until somebody lets go, nothing is drawn.
    expect(await board.kept()).toEqual(before);
    await board.up();
    const { text: after } = await board.kept();
    expect(after).toMatch(/^ {2}Side: same as Side, as signed out/m);
    // The mouse is over the page now, and no longer over a look.
    await expect(board.part("tip")).not.toContainText("puts it into a page");
    await expect.poll(() => board.isShown("Welcome.Side.User.In")).toBe(true);
    // It's selected, and the part itself still shows what one has looked at there.
    await expect(board.button(/^Name: Side/)).toBeVisible();
    expect(await shown(board)).toEqual(["Me"]);
    // Another look that comes to the same box changes that one.
    await quiet(page);
    await board.pull(await middleOf(board, "loading"), await board.spot("Welcome.Side"));
    expect((await board.kept()).text).toBe(after.replace("as signed out", "as loading"));
    await page.keyboard.press("Control+z");
    await page.keyboard.press("Control+z");
    expect(await board.kept()).toEqual(before);
    expect(board.errors).toEqual([]);
  });
}

test("from the side, a pull on a look turns the board, and nobody reads anything else", async ({
  page,
}) => {
  const board = await open(page);
  const tip = board.part("tip");
  // In the middle of the window, it's still below the mouse once the board has turned.
  const middle: Point = [DESK.width / 2, DESK.height / 2];
  const [x, y] = await middleOf(board, "signed out");
  await page.mouse.move(x, y);
  await wheel(page, x - middle[0], y - middle[1]);
  await page.mouse.move(...middle);
  await expect(tip).toContainText("puts it into a page");
  const before = await board.kept();
  await page.keyboard.press("2");
  await expect(tip).not.toContainText("puts it into a page");
  await expect(tip).toContainText("shows it in the part");
  await board.pull(middle, [middle[0] + 200, middle[1] - 300]);
  expect(await board.kept()).toEqual(before);
  expect(board.errors).toEqual([]);
});

test("they follow a hand that is still down, and what it leaves alone stays as it was", async ({
  page,
}) => {
  const board = await open(page);
  const before = await pictureOf(board, "signed out");
  await board.choose("Button");
  const from = await board.spot("Side.Menu", 0.2, 0.5);
  await board.down(from);
  const { y, high } = await board.where("Side.Menu");
  await board.move(from, [from[0] + 120, y + high * 0.75]);
  // The button is only a thought so far, and each look has it already.
  await expect.poll(() => pictureOf(board, "signed out")).not.toBe(before);
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect.poll(() => pictureOf(board, "signed out")).toBe(before);
  // Now it stays, and one more letter in its name is there as well.
  await board.pull(from, [from[0] + 120, y + high * 0.75]);
  await expect.poll(() => pictureOf(board, "signed out")).not.toBe(before);
  const after = await pictureOf(board, "signed out");
  await page.keyboard.type("Help");
  await expect.poll(() => pictureOf(board, "signed out")).not.toBe(after);
  await page.keyboard.press("Enter");
  expect((await board.kept()).text).toMatch(/Help"?: button/);
  expect(board.errors).toEqual([]);
});

test("without room for them, the name of the part says how many there are, and a press shows the next one", async ({
  page,
}) => {
  const text = `${TEXT}Shop: screen, 390 x 844\nHelp: screen, 390 x 844\n`;
  const board = await Board.with(page, text, { ...PLACES, Shop: [330, 1000], Help: [0, 1680] });
  await board.look("Side");
  await quiet(page);
  const { x, y } = await board.where("Side");
  const canvas = page.locator("canvas").first();
  // Behind the name, one can press on something.
  let far = 30;
  const at = (): Point => [x + far, y - 21];
  await expect(async () => {
    far = far > 200 ? 30 : far + 8;
    await page.mouse.move(...at());
    await expect(canvas).toHaveCSS("cursor", "pointer", { timeout: 50 });
  }).toPass();
  for (const name of ["In", "Wait", "Me", "In"]) {
    await board.press(at());
    await expect.poll(() => shown(board)).toEqual([name]);
  }
  expect(board.errors).toEqual([]);
});

test("one turns them off in the menu, and they stay off until one wants them again", async ({
  page,
}) => {
  const board = await open(page);
  const turn = async (isOn: boolean): Promise<void> => {
    await board.button("Menu").click();
    const button = page.getByRole("button", { name: "States of the parts" });
    await expect(button).toHaveAttribute("aria-pressed", String(isOn));
    await button.click();
  };
  await turn(true);
  await expect.poll(() => isThere(board, "loading")).toBe(false);
  await board.reload();
  await board.look("Side");
  await quiet(page);
  expect(await isThere(board, "loading")).toBe(false);
  await turn(false);
  await expect.poll(() => isThere(board, "loading")).toBe(true);
  expect(board.errors).toEqual([]);
});

test("in another ink, and at night, they look as if the board had opened in that", async ({
  page,
}, info) => {
  const board = await open(page);
  await board.button("Menu").click();
  const inks = page.getByRole("group", { name: "Ink" });
  await inks.getByRole("button", { name: "violet", exact: true }).click();
  await page.emulateMedia({ colorScheme: "dark" });
  await page.keyboard.press("Escape");
  await page.mouse.move(1, 1);
  await quiet(page);
  const after = await drawnOf(board, "signed out");
  await board.reload();
  await board.look("Side");
  await quiet(page);
  await expect.poll(() => isThere(board, "loading")).toBe(true);
  await quiet(page);
  await expectSame(page, info, { html: await drawnOf(board, "signed out"), engine: after });
  expect(board.errors).toEqual([]);
});

test("whoever is at the same board sees no other state after a press on a look", async ({
  page,
}) => {
  const [ada, ben] = await Board.together(page, TEXT);
  expect(await shown(ben)).toEqual(["Me"]);
  await ada.look("Side");
  await quiet(page);
  await expect(async () => {
    await ada.press(await middleOf(ada, "signed out"));
    expect(await shown(ada)).toEqual(["In"]);
  }).toPass();
  await ben.rest();
  expect(await shown(ben)).toEqual(["Me"]);
  expect([...ada.errors, ...ben.errors]).toEqual([]);
});

test("the words of a part are as sharp with its looks beside it as without them", async ({
  page,
}, info) => {
  // Every step at once, so that nothing is still on its way.
  await page.emulateMedia({ reducedMotion: "reduce" });
  const text = `Side: 380 x 460
  Name: title "The garden of Ada and Ben"
  List: rest, only in full
    Row: 50 high, many
  None: text "Nothing here", only in empty
  Wait: 40 high, only in loading
`;
  const board = await Board.with(page, text);
  /** Its title and what stands beside it, from the whole pixel on where the part begins: without looks, the view is another one. */
  const photos = async (looks: "on" | "off") => {
    await page.evaluate((is) => localStorage.setItem("quickdraw-looks", is), looks);
    await board.reload();
    await board.quiet();
    const { x, y, wide } = await board.where("Side");
    const [left, top] = [Math.round(x), Math.round(y) + 4];
    const style = ".bar, .corner, .die, .hint, .say { opacity: 0 !important }";
    const photo = (from: number, width: number, height: number): Promise<Buffer> =>
      photoOf(page, { clip: { x: left + from, y: top, width, height }, style });
    const title = await photo(4, Math.floor(wide) - 8, 40);
    return { wide, title, beside: await photo(Math.ceil(wide) + 8, 160, 120) };
  };
  const [alone, together] = [await photos("off"), await photos("on")];
  expect(together.wide).toBe(alone.wide);
  expect(together.beside.equals(alone.beside)).toBe(false);
  // One pixel around the same place, a blurred letter has all the colors of a sharp one. So here each pixel counts by itself.
  await expectSame(page, info, { html: alone.title, engine: together.title }, { reach: 0 });
  expect(board.errors).toEqual([]);
});

test("a page shows a part always in the state that one chooses, whatever one looks at in the part", async ({
  page,
}) => {
  const text = `Hoard: screen, 390 x 844
  Bar: same as Bar
Magic: screen, 390 x 844
  Bar: same as Bar
Bar: row, 72 high
  Names: rest
    "Ada": title, only in signed in
    "Nobody": title, only in signed out
  Chats
    "3 chats": text, only in filled
    "No chats": text, only in empty
`;
  const board = await edit(page, "Magic.Bar", text);
  const states = layer(board).getByRole("group", { name: "Shows it" }).getByRole("button");
  await expect(states).toHaveText(["As usual", "signed in", "signed out", "filled", "empty"]);
  const areOn = async (...on: readonly string[]): Promise<void> => {
    await expect(states.and(page.locator("[aria-pressed=true]"))).toHaveText(on);
  };
  await areOn("As usual");
  // A mouse that only goes over one shows that, and nothing comes of it.
  await page.mouse.move(1100, 700);
  await quiet(page);
  const { x, y, wide, high } = await board.where("Magic.Bar");
  const clip = { x: x + 4, y: y + 4, width: wide - 8, height: high - 8 };
  const drawn = (): Promise<Buffer> => photoOf(page, { clip });
  const before = await drawn();
  const isAsBefore = async (): Promise<boolean> => (await drawn()).equals(before);
  await named(board, "signed out").hover();
  await expect.poll(isAsBefore).toBe(false);
  await page.mouse.move(1100, 700);
  await expect.poll(isAsBefore).toBe(true);
  expect((await board.kept()).text).not.toContain(", as ");
  await named(board, "signed out").click();
  await areOn("signed out");
  expect((await board.kept()).text).toContain("  Bar: same as Bar, as signed out\n");
  await expect.poll(() => board.isShown("Magic.Bar.Names.Nobody")).toBe(true);
  expect(await board.isShown("Hoard.Bar.Names.Ada")).toBe(true);
  // Another box in there has states of its own, so both hold.
  await named(board, "empty").click();
  await areOn("signed out", "empty");
  await named(board, "signed in").click();
  await areOn("signed in", "empty");
  expect((await board.kept()).text).toContain("  Bar: same as Bar, as empty, as signed in\n");
  await named(board, "As usual").click();
  await areOn("As usual");
  expect((await board.kept()).text).not.toContain(", as ");
  // Each press is one step.
  await page.keyboard.press("Control+z");
  await areOn("signed in", "empty");
  // Whatever shows no part has no such line.
  await board.press(await board.spot("Magic"));
  await expect(field(board, "Name")).toHaveValue("Magic");
  await expect(layer(board).getByRole("group", { name: "Shows it" })).toBeHidden();
  expect(board.errors).toEqual([]);
});
