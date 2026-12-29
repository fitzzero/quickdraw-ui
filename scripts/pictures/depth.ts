// The pictures of docs/charts.md and docs/scenes.md: a chart in its depth and from the front, the panel beside it, and a scene
// that lies behind a page. All of them are pages in demo/, as somebody finds them at that address.
import { readFileSync } from "node:fs";
import type { Browser, Page } from "playwright";
import { openCode } from "./lab";
import { save } from "./stills";

interface Still {
  readonly name: string;
  readonly demo: "charts" | "harbour";
  /** What stands in the address. */
  readonly asks: string;
  readonly size: { readonly width: number; readonly height: number };
  readonly density?: number;
  /** What one sees of the page. Without it, that's all of it. */
  readonly clip?: (page: Page) => Promise<{ x: number; y: number; width: number; height: number }>;
}
const [CHART, PAGE] = [
  { width: 1180, height: 660 },
  { width: 1440, height: 900 },
];
/** Ten past one, on the day after the evening on which it begins. */
const AT = 37 * 3600 + 600;
const chart: Still["clip"] = async (page) => {
  const box = await page.locator("[data-used]").first().boundingBox();
  const { x = 0, y = 0, width = 0, height = 0 } = box ?? {};
  return { x, y, width, height: height + 8 };
};
const ofDay = { demo: "charts", size: CHART } as const;
const STILLS: readonly Still[] = [
  { ...ofDay, name: "chart", asks: `?look=night&at=${AT}`, clip: chart },
  { ...ofDay, name: "chart-front", asks: `?look=night&at=${AT}&front`, clip: chart },
  {
    ...{ ...ofDay, name: "chart-parts", asks: `?look=night&at=${AT}&chosen=photos` },
    clip: async (page) => {
      const { x = 0, width = 0 } = (await page.locator("[data-used]").first().boundingBox()) ?? {};
      const left = x + width + 4;
      return { x: left, y: 66, width: CHART.width - left, height: CHART.height - 66 };
    },
  },
  // A whole page has more in it than anybody needs twice as sharp.
  { name: "scene", demo: "harbour", size: PAGE, asks: "?still", density: 1 },
];

async function depthStill(browser: Browser, still: Still, folder: string): Promise<void> {
  const { name, demo, asks, size, clip, density = 1.5 } = still;
  const context = await browser.newContext({
    ...{ viewport: size, deviceScaleFactor: density, colorScheme: "dark" },
  });
  const page = await openCode(context, {
    html: readFileSync(`demo/${demo}/index.html`, "utf8"),
    code: `history.replaceState(null, "", ${JSON.stringify(asks)});\n${readFileSync(`demo/${demo}/main.ts`, "utf8")}`,
    folder: `demo/${demo}`,
  });
  await page.locator("canvas").first().waitFor();
  // It turns into its depth first, or rises out of its floor, and that takes a second of its own clock.
  await page.waitForTimeout(6000);
  save(await page.screenshot(clip && { clip: await clip(page) }), name, folder, 97);
  await context.close();
}
export const depthStills = STILLS.map(
  (still) =>
    [still.name, (browser: Browser, folder: string) => depthStill(browser, still, folder)] as const,
);
