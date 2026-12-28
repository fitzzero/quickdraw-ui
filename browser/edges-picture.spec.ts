// An edge that has a width takes nothing away from its box, also when one sees through it, or doesn't see it at all. It's
// the same, whoever draws it. The edge is a thick one here, so nobody takes a missing one for a soft corner.
import { expect, test } from "playwright/test";
import type { App } from "./edges-app";
import { drawn } from "./talk";
import { expectSame } from "./pictures";
import { runApp } from "./run-app";

type Shown = Window & { app: App };
test.use({ viewport: { width: 390, height: 200 } });
for (const isDressed of [false, true]) {
  for (const edge of ["none", "half"] as const) {
    test(`a box is as large with an edge that has ${edge} of its color${isDressed ? ", in a look" : ""}`, async ({
      page,
    }, info) => {
      await runApp(page, "edges-app.ts", [390, 200], false);
      await page.evaluate(([one, is]) => (window as unknown as Shown).app.wear(one, is), [
        edge,
        isDressed,
      ] as const);
      // It takes a while to get from one look to another.
      await page.waitForTimeout(500);
      await expect(page.locator("canvas")).toBeVisible();
      await drawn(page);
      const engine = await page.screenshot();
      await page.evaluate(() => (window as unknown as Shown).app.setPlain(true));
      await expect(page.locator("canvas")).toBeHidden();
      await drawn(page);
      const html = await page.screenshot();
      await expectSame(page, info, { html, engine });
    });
  }
}
