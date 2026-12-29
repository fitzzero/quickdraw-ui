// Firefox can hide what a canvas contains, so that no page knows a device again by that. Tor's browser always does, and
// whoever wants it can switch it on. Then the engine's words would be black bars.
import { expect, test } from "playwright/test";
import { nothingFor } from "./waits";

test.use({
  launchOptions: async ({ browserName, launchOptions }, give) => {
    const hides = { "privacy.resistFingerprinting": true };
    const firefoxUserPrefs = { ...launchOptions.firefoxUserPrefs, ...hides };
    await give(browserName === "firefox" ? { ...launchOptions, firefoxUserPrefs } : launchOptions);
  },
});

test("where a browser hides what a canvas contains, the page stays HTML", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "firefox", "Only Firefox can do that");
  await page.goto("/chats/index.html?every=0&faces");
  const read = await page.evaluate(() => {
    const context = document.createElement("canvas").getContext("2d");
    context?.fillRect(0, 0, 1, 1);
    return [...(context?.getImageData(0, 0, 1, 1).data ?? [])];
  });
  expect(read, "it hides something").not.toEqual([0, 0, 0, 255]);
  await expect(page.locator("[data-picture=there]").first()).toBeVisible();
  // The engine would have been ready long before that.
  await nothingFor(page, 1500);
  await expect(page.locator("canvas")).toBeHidden();
  const title = page.getByRole("heading", { name: "Your chats" });
  await expect(title).not.toHaveCSS("color", "rgba(0, 0, 0, 0)");
  // And everything on it works.
  await page.getByRole("button", { name: "New" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
});
