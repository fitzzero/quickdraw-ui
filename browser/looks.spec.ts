// What every look in garden/ has to hold: whoever adds a file there gets these tests with it. `bun run look` says the
// same in a few seconds.
import { readdirSync } from "node:fs";
import { expect, test } from "playwright/test";
import { checksOf, QUICK, wrongAt } from "./looks";

test.use({ ...QUICK, trace: "off" });

const LOOKS = readdirSync("garden").filter((file) => file.endsWith(".ts"));
for (const look of LOOKS.map((file) => file.slice(0, -".ts".length))) {
  for (const [when, asked] of Object.entries(checksOf(look))) {
    test(`${look} can be read, hit and used ${when}`, async ({ page, browserName }) => {
      const isRoom = when === "with larger words";
      test.skip(browserName !== "chromium" && !isRoom, "Colors are the same everywhere");
      expect(await wrongAt(() => Promise.resolve(page), asked, 1)).toEqual([]);
    });
  }
}
