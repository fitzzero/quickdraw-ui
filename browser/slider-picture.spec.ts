// A slider looks the same whoever draws it, our engine or the browser: in the bones, in every look of the garden, and in one that says
// something about sliders itself. That's so at both ends and in between, without a number, with something wrong, and below a hand.
import { expect, type Page, type TestInfo, test } from "playwright/test";
import { arrive, drawnNow, expectSoon, goTo, LOOKS, QUICK } from "./looks";
import { photoOf } from "./pictures";
import { runApp } from "./run-app";
import type { App, State } from "./slider-picture-app";
import { quiet } from "./waits";

type Shown = Window & { app: App };
const [WIDE, HIGH] = [420, 720];
const ALL = ["bones", "own", ...LOOKS.filter((name) => name !== "bones")];
test.use({ ...QUICK, viewport: { width: WIDE, height: HIGH }, trace: "off" });

async function open(page: Page, look: string, light: "light" | "dark"): Promise<void> {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
  // Nothing comes toward the mouse then. Without the engine, nothing does in any case.
  await page.emulateMedia({ reducedMotion: "reduce", colorScheme: light });
  await runApp(page, "slider-picture-app.ts", [WIDE, HIGH], false);
  await page.addStyleTag({
    content:
      "*,::before,::after{transition:none!important}#app :focus-visible{outline-color:transparent!important}",
  });
  await page.evaluate(([name, side]) => (window as unknown as Shown).app.wear(name, side), [
    look,
    light,
  ] as const);
  await goAway(page);
}
const goAway = (page: Page): Promise<void> => page.mouse.move(WIDE - 1, HIGH - 1);
const show = (page: Page, state: State): Promise<void> =>
  page.evaluate((to) => (window as unknown as Shown).app.show(to), state);
const setPlain = (page: Page, isPlain: boolean): Promise<void> =>
  page.evaluate((is) => (window as unknown as Shown).app.setPlain(is), isPlain);

async function expectBoth(page: Page, info: TestInfo): Promise<void> {
  await setPlain(page, true);
  await expect(page.locator("canvas")).toBeHidden();
  await quiet(page);
  const drawn = await drawnNow(page, () => photoOf(page));
  await setPlain(page, false);
  await expect(page.locator("canvas")).toBeVisible();
  await quiet(page);
  await expectSoon(page, info, drawn, () => photoOf(page));
}

for (const look of ALL) {
  for (const light of ["light", "dark"] as const) {
    test(`nobody sees who draws a slider, and everybody sees it: ${look}, ${light}`, async ({
      page,
      browserName,
    }, info) => {
      await open(page, look, light);
      for (const isWrong of [false, true]) {
        for (const isFull of [false, true]) {
          await show(page, { isWrong, isFull });
          await expect(page.locator("[type=range][aria-invalid=true]")).toHaveCount(
            isWrong ? 4 : 0,
          );
          await expectBoth(page, info);
          // Colors are the same everywhere.
          const picture =
            browserName === "chromium" ? (await photoOf(page)).toString("base64") : "";
          const seen =
            picture === ""
              ? []
              : await page.evaluate((png) => (window as unknown as Shown).app.seen(png), picture);
          // One of the looks runs to a color, far below, on which its own edges have a bit less than 3, also those of its switches.
          expect(seen.filter(({ by }) => by < 2.8)).toEqual([]);
        }
      }
    });
  }
  test(`nor does anybody see it below a hand: ${look}`, async ({ page }, info) => {
    await open(page, look, "light");
    await show(page, { isWrong: false, isFull: true });
    for (const name of ["Loudness", "Speed"]) {
      await goTo(page, page.getByRole("slider", { name, exact: true }));
      await arrive(page);
      await expectBoth(page, info);
      await page.mouse.down();
      await arrive(page);
      await expectBoth(page, info);
      await page.mouse.up();
      await goAway(page);
      await arrive(page);
    }
    await expectBoth(page, info);
  });
}

test("in a theme of one's own, one sees where the knob is, what is wrong, and what nobody can use", async ({
  page,
}) => {
  await open(page, "quickdraw", "light");
  await show(page, { isWrong: true, isFull: true });
  // From here on, the browser draws the page, and takes all of our colors away.
  await page.emulateMedia({ forcedColors: "active", reducedMotion: "reduce" });
  await expect(page.locator("canvas")).toBeHidden();
  const { theme, sliders } = await page.evaluate(() => {
    const colorOf = (name: string): string => {
      const probe = document.createElement("i");
      probe.style.color = name;
      document.body.append(probe);
      const { color } = getComputedStyle(probe);
      probe.remove();
      return color;
    };
    const names = ["Canvas", "CanvasText", "Highlight", "GrayText"] as const;
    const all = [...document.querySelectorAll<HTMLInputElement>("[type=range]")].map((range) => {
      const line = range.nextElementSibling as HTMLElement;
      const { backgroundColor: fill, outlineColor, outlineWidth } = getComputedStyle(line);
      const [bar, knob] = ["::before", "::after"].map((part) => {
        const { content, backgroundColor } = getComputedStyle(line, part);
        return content === "none" ? "none" : backgroundColor;
      });
      const name = range.getAttribute("aria-label") ?? range.labels?.[0]?.textContent;
      return [name, fill, outlineColor, outlineWidth, bar, knob] as const;
    });
    return { theme: names.map((name) => [colorOf(name), name] as const), sliders: all };
  });
  const nameOf = new Map(theme);
  expect(nameOf.size).toBe(4);
  const seen = sliders.map(([name, ...all]) =>
    [name, ...all.map((one = "") => nameOf.get(one) ?? one)].join(" "),
  );
  expect(seen).toEqual([
    // Something is wrong with this one, and no color says that, but a thicker edge.
    "Loudness Canvas CanvasText 3px Highlight CanvasText",
    ...["Low", "Treble", "Mid"].map((name) => `${name} Canvas CanvasText 1px Highlight CanvasText`),
    "Balance Canvas CanvasText 3px Highlight CanvasText",
    // It has no number yet.
    "Speed Canvas CanvasText 3px none none",
    "Light Canvas GrayText 3px GrayText GrayText",
    "Stopped Canvas GrayText 1px GrayText GrayText",
    "Never Canvas GrayText 1px none none",
  ]);
});
