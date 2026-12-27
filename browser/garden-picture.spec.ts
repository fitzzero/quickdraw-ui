// Nobody should notice who draws a look: the engine's picture lies exactly on what the browser draws, for every box
// that somebody can see, and for whatever a hand does with it.
import { test } from "playwright/test";
import {
  arrive,
  type Asked,
  expectBoth,
  hasNight,
  type Hatched,
  LOOKS,
  momentsOf,
  openLook,
  QUICK,
} from "./looks";

// Both pictures are kept when they differ, and a trace would take longer than the test.
test.use({ ...QUICK, trace: "off" });

/** By night, everything stands where it did by day. So a few moments show all colors. */
const COLORS = ["a note and the menu", "a name in the dialog", "the menu in the drawer"];
const isColors = ({ moment }: Asked): boolean => COLORS.includes(moment.name);
const LIGHTS = [
  ["", "light"],
  [" by night", "dark"],
] as const;
const all = LOOKS.flatMap((look) =>
  LIGHTS.flatMap(([when, light]) =>
    (["desk", "phone"] as const).map((on) => ({ look, when, light, on })),
  ),
);
for (const { look, when, light, on } of all) {
  test(`nobody sees who draws ${look}${when} on a ${on}`, async ({
    page,
    deviceScaleFactor,
  }, info) => {
    const isFine = (deviceScaleFactor ?? 1) > 1;
    test.skip(isFine && on === "desk", "Only phones have that many pixels");
    test.skip(light === "dark" && !(await hasNight(page, look)), "It's the same by day");
    // Only small things look otherwise with more pixels.
    const isShort = isFine || light === "dark";
    const own = momentsOf(look, light).filter((one) => one.moment.on === on);
    for (const one of own.filter((each) => !isShort || isColors(each))) {
      await openLook(page, one, false);
      await expectBoth(page, info);
    }
  });
}

for (const look of LOOKS) {
  test(`nobody sees who draws ${look} below a hand`, async ({ page, deviceScaleFactor }, info) => {
    test.skip(deviceScaleFactor !== 1, "A hand looks the same there");
    const moment = { name: "the page", on: "desk" } as const;
    await openLook(page, { look, light: "light", moment }, false);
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
      await expectBoth(page, info, box);
      await page.mouse.down();
      await arrive(page);
      await expectBoth(page, info, box);
      await page.mouse.up();
      // Whatever that opened is closed again.
      await page.evaluate(() => (window as unknown as Hatched).put({}));
    }
  });
}
