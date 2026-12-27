// Nobody should notice who draws a look: the engine's picture lies exactly on what the browser draws, for every box
// that somebody can see, and for whatever a hand does with it.
import { write } from "@fitzzero/quickdraw-ui/twin";
import { expect, test } from "playwright/test";
import { chatsWith } from "../demo/garden/screen";
import { look as Things } from "../demo/things/look";
import { repairsWith } from "../demo/things/screen";
import Quickdraw from "../garden/quickdraw";
import {
  arrive,
  type Asked,
  drawnNow,
  expectBoth,
  expectSoon,
  goTo,
  hasNight,
  type Hatched,
  LOOKS,
  momentsOf,
  openLook,
  QUICK,
  SIZES,
} from "./looks";
import { expectFaces } from "./pictures";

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
      await goTo(page, box);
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

test("the engine knows of a mouse that has rested on a box since before it was there", async ({
  page,
  deviceScaleFactor,
}, info) => {
  test.skip(deviceScaleFactor !== 1, "A hand looks the same there");
  const chats = chatsWith(24, () => () => undefined);
  const { head, body } = write(
    chats.show(chats.start(), () => undefined),
    Quickdraw,
  );
  // The HTML is there first, as a build writes it. Our code only comes when the mouse rests.
  await page.route("**/garden/index.html*", async (route) => {
    const response = await route.fetch();
    const html = (await response.text())
      .replace("</head>", `${head}</head>`)
      .replace('<div id="app"></div>', `<div id="app" class="qd">${body}</div>`);
    await route.fulfill({ response, body: html });
  });
  let letIn = (): void => undefined;
  const rests = new Promise<void>((then) => {
    letIn = then;
  });
  await page.route("**/main.js", async (route) => {
    await rests;
    await route.continue();
  });
  await page.setViewportSize(SIZES.desk);
  // Otherwise, the box would come up below the mouse. Without the engine, nothing does.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/garden/index.html?look=quickdraw", { waitUntil: "commit" });
  const app = page.locator("#app");
  const box = app.getByRole("button", { name: /^Harbour picnic 3/ });
  await expect(box).toBeVisible();
  await goTo(page, box);
  letIn();
  await expect(app.locator("canvas")).toBeVisible();
  await expectFaces(page);
  await expectBoth(page, info, box);
});

test("nothing jumps in when the engine takes over a page that a build has written", async ({
  page,
}, info) => {
  const shop = repairsWith(12);
  const { head, body } = write(
    shop.show(shop.start(), () => undefined),
    Things,
  );
  // First the page alone, as one sees it until our code is there. Then the same with our code.
  let hasCode = false;
  await page.route("**/things/index.html*", async (route) => {
    const response = await route.fetch();
    const html = (await response.text())
      .replace("</head>", `${head}</head>`)
      .replace('<div id="app"></div>', `<div id="app" class="qd">${body}</div>`)
      .replace(/<script type="module".*<\/script>/, (code) => (hasCode ? code : ""));
    await route.fulfill({ response, body: html });
  });
  await page.setViewportSize({ width: 390, height: 700 });
  const address = "/things/index.html?count=12";
  await page.goto(address);
  const written = await drawnNow(page, () => page.screenshot());
  // The button above, and a row with its button at least six times.
  expect(written.sides.length).toBeGreaterThan(12);
  hasCode = true;
  await page.goto(address);
  await expect(page.locator("#app canvas")).toBeVisible();
  // The light around a thing goes around its side as well. In a browser, it's as high as the face, and lies a bit further
  // down. Nobody sees those few steps of 255.
  await expectSoon(page, info, written, () => page.screenshot(), 16);
});
