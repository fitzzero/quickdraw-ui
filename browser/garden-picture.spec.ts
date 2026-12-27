// Nobody should notice who draws a look: the engine's picture lies exactly on what the browser draws, for every box
// that somebody can see, and for whatever a hand does with it.
import { test } from "playwright/test";
import { arrive, type Asked, expectBoth, type Hatched, momentsOf, openLook, QUICK } from "./looks";

// Both pictures are kept when they differ, and a trace would take longer than the test.
test.use({ ...QUICK, trace: "off" });

/** By night, everything stands where it did by day. So a few moments show all colors. */
const COLORS = ["a note and the menu", "a name in the dialog", "the menu in the drawer"];
const isColors = ({ moment }: Asked): boolean => COLORS.includes(moment.name);
const PAGES: Readonly<Record<string, readonly Asked[]>> = {
  bones: momentsOf("bones", "light"),
  "bones by night": momentsOf("bones", "dark").filter(isColors),
  office: momentsOf("office", "light"),
  "office by night": momentsOf("office", "dark").filter(isColors),
  // It's the same by day and by night.
  quickdraw: momentsOf("quickdraw", "dark"),
};
for (const [name, asked] of Object.entries(PAGES)) {
  test(`nobody sees who draws ${name}`, async ({ page, deviceScaleFactor }, info) => {
    // Only phones have that many pixels, and only small things look otherwise there.
    const isFine = (deviceScaleFactor ?? 1) > 1;
    const own = asked.filter((one) => !isFine || (one.moment.on === "phone" && isColors(one)));
    for (const one of own) {
      await openLook(page, one, false);
      await expectBoth(page, info);
    }
  });
}

const HANDS = { bones: "light", office: "light", quickdraw: "dark" } as const;
for (const [look, light] of Object.entries(HANDS)) {
  test(`nobody sees who draws ${look} below a hand`, async ({ page, deviceScaleFactor }, info) => {
    test.skip(deviceScaleFactor !== 1, "A hand looks the same there");
    await openLook(page, { look, light, moment: { name: "the page", on: "desk" } }, false);
    const app = page.locator("#app");
    const boxes = [
      app.getByRole("button", { name: "New Chat" }),
      app.getByRole("button", { name: "Your account" }),
      app.getByRole("button", { name: /^Harbour picnic 3/ }),
      app.getByRole("link", { name: "Game" }),
    ];
    for (const box of boxes) {
      await box.hover();
      await arrive(page);
      await expectBoth(page, info);
      await page.mouse.down();
      await arrive(page);
      await expectBoth(page, info);
      await page.mouse.up();
      // Whatever that opened is closed again.
      await page.evaluate(() => (window as unknown as Hatched).put({}));
    }
  });
}
