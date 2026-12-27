// What every look in garden/ has to hold: whoever adds a file there gets these tests with it. `bun run look` says the
// same in a few seconds.
import { expect, test } from "playwright/test";
import { checksOf, hasNight, LOOKS, QUICK, wrongAt } from "./looks";

test.use({ ...QUICK, trace: "off" });

for (const look of LOOKS) {
  for (const [when, asked] of Object.entries(checksOf(look))) {
    test(`${look} can be read, hit and used ${when}`, async ({ page, browserName }) => {
      const isRoom = when === "with larger words";
      test.skip(browserName !== "chromium" && !isRoom, "Colors are the same everywhere");
      test.skip(when === "by night" && !(await hasNight(page, look)), "It's the same by day");
      expect(await wrongAt(() => Promise.resolve(page), asked, 1)).toEqual([]);
    });
  }
}
