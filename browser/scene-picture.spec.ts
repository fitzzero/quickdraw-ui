// A scene looks the same, whoever draws it: the engine with its light, or a browser with an SVG. That's what one sees before the
// engine is there, on paper and without a graphics card. So nothing may jump when the engine takes over.
import { expect, test } from "playwright/test";
import { expectSame, photoOf } from "./pictures";
import { runApp } from "./run-app";
import type { Shown } from "./scene";
import type { State } from "./scene-app";

/** So wide, all of its boxes begin on whole pixels of any screen. */
const SIZE = { width: 1004, height: 640 };
test.use({ viewport: SIZE });

const STATES: Readonly<Record<string, Partial<State>>> = {
  "from the side": {},
  "from the other side": { stand: { around: 130, above: 28 } },
  "with one that somebody has chosen": { chosen: "Ferry", stand: { around: 20, above: 50 } },
};
for (const look of ["bones", "night"] as const) {
  test(`a scene is the same in an SVG, in ${look}`, async ({ page }, info) => {
    page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
    await page.emulateMedia({ colorScheme: look === "night" ? "dark" : "light" });
    await runApp(page, "scene-app.ts", [SIZE.width, SIZE.height], false);
    await page.evaluate((one) => (window as unknown as Shown).wear(one), look);
    for (const [name, state] of Object.entries(STATES)) {
      await test.step(name, async () => {
        const photos: Buffer[] = [];
        for (const isPlain of [true, false]) {
          await page.evaluate(
            async ([next, plain]) => {
              const { app } = window as unknown as Shown;
              app.playing.setPlain(plain);
              app.set(() => ({ hasNames: false, chosen: undefined, stand: undefined, ...next }));
              // Long enough for every way in it to be at its end.
              await new Promise<void>((then) => {
                setTimeout(then, plain ? 100 : 1600);
              });
            },
            [state, isPlain] as const,
          );
          await expect(page.locator(".qd-sketch")).toHaveCount(isPlain ? 1 : 0);
          photos.push(await photoOf(page));
        }
        const [html, engine] = photos as [Buffer, Buffer];
        await expectSame(page, info, { html, engine }, { plain: 14, allow: 0.002 });
      });
    }
  });
}

test("each name stands at the same place, whoever draws the page", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await runApp(page, "scene-app.ts", [SIZE.width, SIZE.height], false);
  const seen: (readonly (readonly [says: string, x: number, y: number])[])[] = [];
  for (const isPlain of [false, true]) {
    await page.evaluate(async (plain) => {
      (window as unknown as Shown).app.playing.setPlain(plain);
      await new Promise<void>((then) => {
        setTimeout(then, 200);
      });
    }, isPlain);
    seen.push(
      await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>("#app *")]
          .filter(({ style }) => style.translate !== "" && style.visibility === "")
          .map((one) => {
            const { x, y } = one.getBoundingClientRect();
            return [one.innerText, x, y] as const;
          }),
      ),
    );
  }
  const [engine = [], browser = []] = seen;
  // Four towers, and at least two of the plots.
  expect(engine.length).toBeGreaterThan(5);
  expect(browser.map(([says]) => says)).toEqual(engine.map(([says]) => says));
  for (const [k, [says, x, y]] of browser.entries()) {
    const [, left = 0, top = 0] = engine[k] ?? [];
    expect(Math.hypot(x - left, y - top), says).toBeLessThanOrEqual(1);
  }
});
