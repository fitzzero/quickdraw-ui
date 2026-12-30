// The sign behind the words of a head says by what the rows of a table are sorted. It takes no room, so no column gets wider by it. But a
// column can be only as wide as its head, and then the sign has to fit in there as well.
import { expect, type Locator, type Page, test } from "playwright/test";
import { onScreen } from "./pictures";
import { runApp } from "./run-app";
import type { SignApp } from "./sign-app";
import { quiet } from "./waits";

type Hatch = Window & { app: SignApp };
/** How much room there is in a head before its words, and behind the sign, and how wide it is. */
interface Room {
  readonly before: number;
  readonly behind: number;
  readonly wide: number;
}
/** No browser says where something stands that only the style sheet writes. So this adds it up. */
const roomIn = (head: Locator): Promise<Room> =>
  head.evaluate((one) => {
    const [inside, range] = [one.querySelector(".in") as Element, document.createRange()];
    range.selectNodeContents(inside);
    const [box, words] = [one.getBoundingClientRect(), range.getBoundingClientRect()];
    const { fontWeight, fontSize, fontFamily, marginLeft } = getComputedStyle(inside, "::after");
    const context = document.createElement("canvas").getContext("2d") as CanvasRenderingContext2D;
    context.font = `${fontWeight} ${fontSize} ${fontFamily}`;
    const sign = Number.parseFloat(marginLeft) + context.measureText("↑").actualBoundingBoxRight;
    return {
      before: words.left - box.left,
      behind: box.right - words.right - sign,
      wide: box.width,
    };
  });
/** Sorts by one head after the other. */
async function sortBy(
  page: Page,
  heads: readonly Locator[],
  press: (head: Locator) => Promise<unknown>,
): Promise<void> {
  for (const [nth, head] of heads.entries()) {
    const { wide } = await roomIn(head);
    await press(head);
    await expect(head).toHaveAttribute("data-sorted", /up|down/);
    await onScreen(page);
    await quiet(page);
    const now = await roomIn(head);
    expect(now.before, `the words of head ${nth}`).toBeGreaterThan(2);
    expect(now.behind, `the sign of head ${nth}`).toBeGreaterThan(0.5);
    expect(now.wide, `head ${nth}`).toBeCloseTo(wide, 1);
  }
}

test("it stands inside of a button that is only as wide as its words", async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 760 });
  await page.goto("/moorings/index.html?count=30");
  await expect(page.locator("canvas")).toBeVisible();
  const heads = ["Home port", "Berth", "Here since"].map((name) =>
    page.getByRole("button", { name, exact: true }),
  );
  await sortBy(page, heads, (head) => head.click());
});
test("it stands inside of a link, whose words begin at the left", async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 600 });
  await runApp(page, "sign-app.ts", [900, 600], false);
  const heads = ["Name", "Size", "Changed"].map((name) =>
    page.getByRole("link", { name, exact: true }),
  );
  await sortBy(page, heads, async (head) => {
    const by = (await head.textContent()) ?? "";
    await page.evaluate((says) => (window as unknown as Hatch).app.set(() => ({ by: says })), by);
  });
});
