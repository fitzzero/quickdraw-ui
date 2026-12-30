// Words that stand out in a page that a build has written: what code says by now counts, and whatever others have made of them stays.
import { expect, test } from "playwright/test";
import { linkTo, open, play, said, type Shown, SIZE } from "./marks-links-page";

test.use({ viewport: { width: SIZE[0], height: SIZE[1] } });
test.beforeEach(({ page }) => open(page));
test.afterEach(async ({ page }) => {
  expect(await said(page)).toEqual([]);
});

test("a page that a build has written leads where code says by now, and nobody writes the rest of it anew", async ({
  page,
}) => {
  await page.evaluate(() => {
    const { app } = window as unknown as Shown;
    app.write();
    const { words, link } = app.make;
    app.set({ heading: words("All about ", link("the picnic", "/plans/9")) });
  });
  const picnic = linkTo(page, "the picnic");
  await expect(picnic).toHaveAttribute("href", "/plans/7");
  const before = await picnic.elementHandle();
  await picnic.focus();
  await play(page);
  await expect(picnic).toHaveAttribute("href", "/plans/9");
  await expect(picnic).toBeFocused();
  expect(await picnic.evaluate((one, other) => one === other, before)).toBe(true);
});

test("where a build has written other marks than code says by now, a page shows all that code says", async ({
  page,
}) => {
  await page.evaluate(() => {
    const { app } = window as unknown as Shown;
    const { words, bold, code, link } = app.make;
    const lines = [
      words(bold("Ada"), " is ", code("away")),
      words("See ", link("the plan", "/plans/8")),
      words("Gone. ", link("Undo", app.tell("undo"))),
    ];
    app.set({ note: "Total: 10", lines: lines.map((says, id) => ({ id, says })) });
    app.write();
    // Each of these says the same as before, and only the marks are gone.
    const by = ["Ada is away", "See the plan", words("Gone. ", link("Undo", null))];
    app.set({ note: "Total: 250", lines: by.map((says, id) => ({ id, says })) });
  });
  await expect(page.locator("#app b")).toHaveText("Ada");
  await play(page);
  await expect(page.locator("#app p", { hasText: "Total" })).toHaveText("Total: 250");
  await expect(page.locator("#app :is(b, code, a[role])")).toHaveCount(0);
  await expect(linkTo(page, "the plan")).toHaveCount(0);
});

for (const tag of ["b", "font"]) {
  test(`what an extension has made of the words before our code came stays, with <${tag}>`, async ({
    page,
  }) => {
    await page.evaluate((name) => {
      const { app } = window as unknown as Shown;
      app.write();
      const text = [...document.querySelectorAll("#app p")].find(
        ({ textContent }) => textContent === "Nothing new",
      );
      if (text) {
        text.innerHTML = `<${name}>Not</${name}>hing <${name}>ne</${name}>w`;
      }
    }, tag);
    await play(page, { isPlain: true });
    const text = page.locator("#app p", { hasText: "Nothing new" });
    expect(await text.innerHTML()).toBe(`<${tag}>Not</${tag}>hing <${tag}>ne</${tag}>w`);
  });
}
