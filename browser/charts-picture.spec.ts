// A chart from the front looks the same, whoever draws it: the engine with its light, or a browser with an SVG. That's what one
// sees before the engine is there, on paper and without a graphics card. So nothing may jump when the engine takes over.
import { expect, test } from "playwright/test";
import type { App, State } from "./charts-app";
import { expectSame, photoOf } from "./pictures";
import { runApp } from "./run-app";

type Shown = Window & { app: App; wear: (look: string) => void };
/** So wide, all of its boxes begin on whole pixels of any screen. */
const SIZE = { width: 804, height: 520 };
test.use({ viewport: SIZE });

const STATES: Readonly<Record<string, Partial<State>>> = {
  "with a moment": { view: { isFront: true, at: 30_000 } },
  "with a chosen lane": { view: { isFront: true, at: 60_000, chosen: "Shops" } },
  "with days": { view: { isFront: true }, depth: "days" },
  "closer in": { view: { isFront: true, window: [30_000, 52_000] } },
};
for (const look of ["bones", "night"] as const) {
  test(`the front is the same in an SVG, in ${look}`, async ({ page }, info) => {
    page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
    await page.emulateMedia({
      colorScheme: look === "night" ? "dark" : "light",
      reducedMotion: "reduce",
    });
    await runApp(page, "charts-app.ts", [SIZE.width, SIZE.height], false);
    await page.evaluate((one) => (window as unknown as Shown).wear(one), look);
    for (const [name, state] of Object.entries(STATES)) {
      await test.step(name, async () => {
        const photos: Buffer[] = [];
        for (const isPlain of [true, false]) {
          await page.evaluate(
            async ([next, plain]) => {
              const { app } = window as unknown as Shown;
              app.playing.setPlain(plain);
              app.set(() => ({ path: [], view: {}, depth: "each", hasWords: false, ...next }));
              for (let frame = 0; frame < 4; frame++) {
                await new Promise(requestAnimationFrame);
              }
            },
            [state, isPlain] as const,
          );
          if (!isPlain) {
            await page.locator("#app canvas:not([hidden])").waitFor();
          }
          await expect(page.locator(".qd-sketch")).toHaveCount(isPlain ? 1 : 0);
          photos.push(await photoOf(page));
        }
        const [html, engine] = photos as [Buffer, Buffer];
        // Light goes around every bend there, and an SVG only knows how far away the line is.
        await expectSame(page, info, { html, engine }, { plain: 14, allow: 0.001 });
      });
    }
  });
}
