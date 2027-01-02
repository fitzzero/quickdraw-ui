// The bars of a board, and its upper corners: where they stand, what they say, and what one does there with keys.
import { expect, type Locator, test } from "playwright/test";
import { Board, KEYS } from "./board";
import { enter } from "./waits";

const DESK = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 780 };
test.use({ contextOptions: { reducedMotion: "reduce" }, viewport: DESK });

const PAGE = `Page: screen, 390 x 844
  Head: 64 high
  List: 200 high
    First: 40 high
`;

test("a screen reader hears a toolbar, and the arrows go along it", async ({ page }) => {
  const board = await Board.with(page, PAGE);
  const tools = board.bar("Tools");
  await expect(tools).toMatchAriaSnapshot(`
    - toolbar "Tools":
      - button "Hand"
      - button "Select" [pressed]
      - button "Try"
      - button "Page"
      - button "Box"
      - button "Words"
      - button "Button"
      - button "Field"
      - button "Picture"
      - button "Arrow"
      - button "Say something"
      - button "More"
  `);
  const at = (name: string): Promise<void> =>
    expect(tools.getByRole("button", { name, exact: true })).toBeFocused();
  // It's one stop for Tab.
  await expect(tools.locator("button[tabindex='0']")).toHaveCount(1);
  await tools.locator("button[tabindex='0']").focus();
  await at("Hand");
  for (const [key, name] of [
    ["ArrowRight", "Select"],
    ["ArrowRight", "Try"],
    ["ArrowRight", "Page"],
    ["ArrowLeft", "Try"],
    ["End", "More"],
    ["Home", "Hand"],
    ["ArrowRight", "Select"],
    ["ArrowRight", "Try"],
    ["ArrowRight", "Page"],
    ["ArrowRight", "Box"],
  ] as const) {
    await page.keyboard.press(key);
    await at(name);
  }
  await page.keyboard.press("Enter");
  await board.expectTool("Box");
  await at("Box");
  await expect(board.part("tip")).toHaveRole("status");
  await expect(board.part("tip")).toHaveText(/^Pull draws a box/);
  // A tool that is chosen in "More" shows there.
  await enter(tools.getByRole("button", { name: "More" }));
  await at("Choice");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await board.expectTool("Link");
  await expect(board.panel).toHaveCount(0);
  expect(board.errors).toEqual([]);
});

test("a list of all keys opens with one of them, and goes away with it", async ({ page }) => {
  const board = await Board.with(page, PAGE);
  const list = board.part("all-keys");
  await board.press(await board.spot("Page.Head"));
  // The name of what is selected shows its key, as the tools do.
  await expect(board.part("about .name kbd")).toHaveText("↵");
  await expect(board.button("Name: Head")).toHaveAttribute("title", "Head (↵)");
  await page.keyboard.press("?");
  await expect(list).toBeVisible();
  for (const name of Object.keys(KEYS)) {
    await expect(list.getByText(name, { exact: true })).toBeVisible();
  }
  await page.keyboard.press("?");
  await expect(list).toBeHidden();
  await board.button("Menu").click();
  await board.button("All keys").click();
  await expect(list).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(list).toBeHidden();
  // What was selected still is, and the keys are for the board again.
  await expect(board.button("Name: Head")).toBeVisible();
  await page.keyboard.press("Delete");
  expect(await board.isShown("Page.Head")).toBe(false);
  await page.keyboard.press("?");
  await board.press([40, 400]);
  await expect(list).toBeHidden();
  expect(board.errors).toEqual([]);
});

test("at the lower left one reads how near one is, and goes nearer or further away", async ({
  page,
}) => {
  const board = await Board.with(page, PAGE);
  const zoom = board.button(/^\d+%$/);
  const wide = async (): Promise<number> => Math.round((await board.where("Page")).wide);
  const isAt = async (part: number): Promise<void> => {
    await expect(zoom).toHaveText(`${Math.round(part * 100)}%`);
    expect(Math.abs((await wide()) - 390 * part)).toBeLessThan(3);
  };
  await zoom.click();
  await isAt(1);
  await board.button("Nearer").click();
  await isAt(1.25);
  await board.button("Further away").click();
  await board.button("Further away").click();
  await isAt(0.8);
  // Keys do the same.
  await page.keyboard.press("0");
  await isAt(1);
  await page.keyboard.press("-");
  await isAt(0.8);
  await page.keyboard.press("+");
  await isAt(1);
  // And so do two fingers, or a wheel.
  await page.mouse.move(640, 400);
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, 60);
  await page.keyboard.up("Control");
  await expect(zoom).not.toHaveText("100%");
  // It's still that number when the menu opens beside it.
  const near = (await zoom.textContent()) ?? "";
  await board.button("Menu").click();
  await expect(zoom).toHaveText(near);
  await page.keyboard.press("Escape");
  await board.button("Whole board").click();
  expect((await board.where("Page")).high).toBeLessThan(DESK.height);
  expect(board.errors).toEqual([]);
});

test("whoever zooms above a bar means the board, and never the page of the browser", async ({
  page,
}) => {
  const board = await Board.with(page, PAGE);
  await board.press(await board.spot("Page.List", 0.5, 0.8));
  const wide = async (): Promise<number> => (await board.where("Page")).wide;
  const zoomAbove = async (part: Locator): Promise<void> => {
    const before = await wide();
    const { x = 0, y = 0, width = 0, height = 0 } = (await part.boundingBox()) ?? {};
    await page.mouse.move(x + width / 2, y + height / 2);
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, 60);
    await page.keyboard.up("Control");
    await expect.poll(wide).toBeLessThan(before);
  };
  for (const name of ["Selected", "Tools", "Board"] as const) {
    await zoomAbove(board.bar(name));
  }
  await page.keyboard.press("e");
  await zoomAbove(board.part("layer"));
  // In a test, only Firefox zooms its page by that. And then it does so for all pages of this site, also in the next test.
  expect(await page.evaluate(() => innerWidth)).toBe(DESK.width);
  expect(board.errors).toEqual([]);
});

test("on a phone, the tools stand near the thumb, and what there is no room for is behind More", async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  const board = await Board.with(page, PAGE);
  const names = ["Select", "Try", "Page", "Box", "Words", "Arrow", "More"];
  expect(await board.names("Tools")).toEqual(names);
  const { y = 0, height = 0 } = (await board.bar("Tools").boundingBox()) ?? {};
  expect(PHONE.height - y - height).toBeLessThan(12);
  for (const name of ["Say something", "Button", "Field", "Picture", "Hand"]) {
    await board.pressTool(name);
    // It shows in the bar, in the place of "More".
    expect(await board.names("Tools")).toEqual([...names.slice(0, -1), name]);
    await board.expectTool(name);
  }
  // Nobody has these keys there.
  await page.keyboard.press("Escape");
  await board.press(await board.spot("Page.Head"));
  await expect(board.button("Name: Head")).toBeVisible();
  for (const key of await board.part("bar kbd").all()) {
    await expect(key).toBeHidden();
  }
  // A page ends above both bars. The one of the whole board comes back when nothing is selected.
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await board.button("Whole board").click();
  const { y: low = 0 } = (await board.bar("Board").boundingBox()) ?? {};
  const { y: top, high } = await board.where("Page");
  expect(top + high).toBeLessThan(low);
  expect(board.errors).toEqual([]);
});

test("whoever may only look has the tools that change nothing, and no key gives them another one", async ({
  page,
}) => {
  await page.setViewportSize({ width: 2562, height: 800 });
  const [ada] = await Board.together(page, PAGE);
  await ada.press(await ada.spot("Page.Head"));
  await ada.choose("Box");
  await page.evaluate(() =>
    (window as unknown as { seats: { let: (canDraw: boolean) => void }[] }).seats[0]?.let(false),
  );
  await ada.expectTool("Select");
  expect(await ada.names("Tools")).toEqual(["Hand", "Select", "Try"]);
  const before = await ada.kept();
  for (const key of "pbrtufiac") {
    await page.keyboard.press(key);
    await ada.expectTool("Select");
  }
  await ada.press(await ada.spot("Page.List"));
  await expect(ada.bar("Selected")).toBeHidden();
  await page.keyboard.press("h");
  await ada.expectTool("Hand");
  const [first, from] = [await ada.where("Page"), await ada.spot("Page.List")];
  await ada.pull(from, [from[0] + 40, from[1] + 10]);
  expect(Math.round((await ada.where("Page")).x - first.x)).toBe(40);
  // What they try changes nothing either.
  await page.keyboard.press("g");
  await ada.press(await ada.spot("Page.List"));
  await expect(ada.part("over").getByRole("main")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(ada.part("over")).toHaveCount(0);
  await ada.expectTool("Select");
  expect(await ada.kept()).toEqual(before);
  expect(ada.errors).toEqual([]);
});

for (const { width, height } of [DESK, PHONE]) {
  test(`the app's own things stand in the upper corners, and lie over nothing: ${width} pixels`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    const name = "A game with a dragon, and with everything else that a name can say";
    const board = await Board.open(page, false, `?new&name=${encodeURIComponent(name)}`);
    const rectOf = async (part: string): Promise<{ left: number; right: number; low: number }> => {
      const box = await board.part(part).boundingBox();
      const { x = 0, y = 0, width: wide = 0, height: high = 0 } = box ?? {};
      return { left: x, right: x + wide, low: y + high };
    };
    const [start, tools, end] = [await rectOf("start"), await rectOf("tools"), await rectOf("end")];
    const isBeside = tools.low < height / 2;
    expect(start.left).toBeGreaterThanOrEqual(8);
    expect(start.right).toBeLessThan(isBeside ? tools.left : end.left);
    expect(isBeside ? tools.right : start.right).toBeLessThan(end.left);
    expect(end.right).toBeLessThanOrEqual(width - 8);
    // A name that is too long ends with dots, and the whole corner is one to press.
    const words = board.part("start").getByText(name);
    expect(await words.evaluate((one) => one.scrollWidth > one.clientWidth)).toBe(true);
    // They look like the board's own buttons.
    const look = (part: string): Promise<string> =>
      board.part(part).evaluate((one) => {
        const { height: high, borderRadius, fontSize, color } = getComputedStyle(one);
        return [high, borderRadius, fontSize, color].join();
      });
    expect(await look("start a")).toBe(await look("end .talks"));
    await board.part("start a").click();
    await expect(page).toHaveURL(/:\d+\/index\.html/);
    expect(board.errors).toEqual([]);
  });
}

for (const width of [700, 960]) {
  test(`with the threads open, one can press each button of the bars in a window of ${width} pixels`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 760 });
    // Above and below this box there is no room for its bar.
    const board = await Board.with(page, "Page: screen, 390 x 844\n  List: rest\n");
    await board.part("talks").click();
    await expect(board.part("threads")).toBeVisible();
    await board.press(await board.spot("Page.List", 0.5, 0.8));
    await expect(board.bar("Selected")).toBeVisible();
    /** What something else lies over. */
    const lost = (within: string): Promise<readonly (string | null)[]> =>
      board.part("board").evaluate((one, where) => {
        const root = one.getRootNode() as ShadowRoot;
        return [...one.querySelectorAll<HTMLElement>(where)]
          .filter((button) => {
            const { left, top, width: wide, height: high } = button.getBoundingClientRect();
            const hit = root.elementFromPoint(left + wide / 2, top + high / 2);
            return wide > 0 && hit?.closest("button") !== button;
          })
          .map((button) => button.getAttribute("aria-label"));
      }, within);
    expect(await lost(".bar .part button")).toEqual([]);
    // Whatever opens above one of them has room beside the threads, too, and lies over the other bars.
    let count = 0;
    for (const bar of ["Tools", "Board", "Selected"] as const) {
      const more = board.bar(bar).getByRole("button", { name: /^(More|Menu)$/ });
      if (await more.isVisible()) {
        await more.click();
        expect(await lost(".choose button"), bar).toEqual([]);
        await page.keyboard.press("Escape");
        count++;
      }
    }
    expect(count).toBe(2);
    expect(board.errors).toEqual([]);
  });
}
