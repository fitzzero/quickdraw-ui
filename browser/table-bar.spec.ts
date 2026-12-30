// A scroll bar that takes some room beside the rows of a table, as on a desk with a mouse. Other tests never see one: a browser that
// Playwright starts hides them.
import { expect, test } from "playwright/test";
import { onScreen } from "./pictures";
import { bringLines, linesOf, NOTHING } from "./table-lines";
import { quiet } from "./waits";

test.use({
  launchOptions: async ({ browserName, launchOptions }, give) => {
    const ignoreDefaultArgs = ["--hide-scrollbars"];
    await give(
      browserName === "chromium" ? { ...launchOptions, ignoreDefaultArgs } : launchOptions,
    );
  },
});
test.beforeEach(({ browserName }) => {
  test.skip(browserName !== "chromium", "only there one can say that it shows them");
});

for (const zoom of [1, 1.5]) {
  test(`the head of a table stands above its columns, on a page that begins ${zoom} times as large and changes`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1180, height: 760 });
    await bringLines(page);
    await page.addInitScript((by) => {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(`#app{zoom:${by}}`);
      document.adoptedStyleSheets = [sheet];
    }, zoom);
    await page.goto("/moorings/index.html");
    await expect(page.locator("canvas")).toBeVisible();
    await quiet(page);
    const table = page.getByRole("table", { name: "Boats" });
    const list = table.locator(".v");
    expect(
      await list.evaluate((one: HTMLElement) => one.offsetWidth - one.clientWidth),
    ).toBeGreaterThan(4);
    expect((await linesOf(table)).off).toBeLessThan(NOTHING);
    for (const now of ["1", "2", "0.75"]) {
      await page.evaluate((by) => {
        (document.getElementById("app") as HTMLElement).style.setProperty("zoom", by, "important");
      }, now);
      await onScreen(page);
      await quiet(page);
      expect((await linesOf(table)).off, `${now} times as large`).toBeLessThan(NOTHING);
    }
  });
}
test("the head of a table stands above its columns, on a page that nobody could see at first", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1180, height: 760 });
  await bringLines(page);
  await page.addInitScript(() => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync("#app{display:none}");
    document.adoptedStyleSheets = [sheet];
  });
  await page.goto("/moorings/index.html");
  const table = page.locator("[role=table]");
  await expect(table).toBeAttached();
  await page.evaluate(() => {
    document.adoptedStyleSheets = [];
  });
  await expect(page.locator("canvas")).toBeVisible();
  await quiet(page);
  const { rows, off } = await linesOf(table);
  expect(rows).toBeGreaterThan(10);
  expect(off).toBeLessThan(NOTHING);
});
