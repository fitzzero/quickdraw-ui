// The pictures of docs/charts.md: one chart in its depth and from the front, and the panel beside it. All of them are the page
// in demo/charts, as somebody finds it at that address.
import { readFileSync } from "node:fs";
import type { Browser, Page } from "playwright";
import { openCode } from "./lab";
import { save } from "./stills";

interface Still {
  readonly name: string;
  /** What stands in the address behind the look. */
  readonly asks: string;
  /** What one sees of the page, by the name of a box in it. */
  readonly clip: (page: Page) => Promise<{ x: number; y: number; width: number; height: number }>;
}
const SIZE = { width: 1180, height: 660 };
/** Ten past one, on the day after the evening on which it begins. */
const AT = 37 * 3600 + 600;
const chart: Still["clip"] = async (page) => {
  const box = await page.locator("[data-used]").first().boundingBox();
  const { x = 0, y = 0, width = 0, height = 0 } = box ?? {};
  return { x, y, width, height: height + 8 };
};
const STILLS: readonly Still[] = [
  { name: "chart", asks: `&at=${AT}`, clip: chart },
  { name: "chart-front", asks: `&at=${AT}&front`, clip: chart },
  {
    ...{ name: "chart-parts", asks: `&at=${AT}&chosen=photos` },
    clip: async (page) => {
      const { x = 0, width = 0 } = (await page.locator("[data-used]").first().boundingBox()) ?? {};
      const left = x + width + 4;
      return { x: left, y: 66, width: SIZE.width - left, height: SIZE.height - 66 };
    },
  },
];

async function chartStill(browser: Browser, still: Still, folder: string): Promise<void> {
  const context = await browser.newContext({
    ...{ viewport: SIZE, deviceScaleFactor: 1.5, colorScheme: "dark" },
  });
  const address = JSON.stringify(`?look=night${still.asks}`);
  const page = await openCode(context, {
    html: readFileSync("demo/charts/index.html", "utf8"),
    code: `history.replaceState(null, "", ${address});\n${readFileSync("demo/charts/main.ts", "utf8")}`,
    folder: "demo/charts",
  });
  await page.locator("canvas").first().waitFor();
  // It turns from its front into the depth first, and that takes a second of its own clock.
  await page.waitForTimeout(6000);
  save(await page.screenshot({ clip: await still.clip(page) }), still.name, folder, 97);
  await context.close();
}
export const chartStills = STILLS.map(
  (still) =>
    [still.name, (browser: Browser, folder: string) => chartStill(browser, still, folder)] as const,
);
