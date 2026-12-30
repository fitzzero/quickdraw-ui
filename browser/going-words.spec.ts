// Links in the words of a text, in an app with several pages: they go the way of all others, and one that calls a function does only that.
import { expect, test } from "playwright/test";
import { going } from "./going";

test.use({ viewport: { width: 900, height: 600 } });

going(
  "a link in a text goes the same way as any other, there and back",
  async (app) => {
    const { page } = app;
    const all = app.link("all dishes");
    // The code of that page comes while a hand is only near it.
    expect(app.times("/all-")).toBe(0);
    await all.hover();
    await expect.poll(() => app.times("/all-")).toBe(1);
    await all.click();
    await app.isAt("What do we eat tonight?", "/");
    await expect(app.title("What do we eat tonight?")).toBeFocused();
    await page.goBack();
    await app.isAt("There is nothing here", "/no/such/page");
    await expect(all).toBeFocused();
    await all.press("Enter");
    await app.isAt("What do we eat tonight?", "/");
    expect(app.loads).toBe(0);
  },
  "/no/such/page",
  "Not found",
);

going("a link in a text that calls a function does only that, also twice at once", async (app) => {
  const { page } = app;
  await app.link("Our week").click();
  await app.isAt("Week 1", "/week");
  await app.call(({ app: own }) => own.go("/dish/[id]", { id: 99 }));
  await app.isAt("There is nothing here", "/dish/99");
  await app.button("go back").evaluate((link: HTMLElement) => {
    link.click();
    link.click();
  });
  await app.isAt("Week 1", "/week");
  // That was one page back, and not two.
  await page.goForward();
  await app.isAt("There is nothing here", "/dish/99");
  expect(app.loads).toBe(0);
});
