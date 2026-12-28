// What a picture of each look costs on the graphics card, beside the same page in flat colors, as every app has it. Run
// it by hand while nothing else runs, and `bun run dev` before it: node scripts/speed-looks.mjs --card
// It paints each picture many times over, so nothing else that a browser does is in the numbers. Without `--card`,
// Chrome's painter in software does it. That one goes through all of a program for every pixel, where a card skips what
// it doesn't need, so there a look costs more. It's quicker with a processor for each screen:
// taskset -c 3 node scripts/speed-looks.mjs phone & taskset -c 5 node scripts/speed-looks.mjs desk
import { readdirSync } from "node:fs";
import { chromium } from "playwright";

const isCard = process.argv.includes("--card");
const ANGLE = process.platform === "darwin" ? "metal" : "vulkan";
const PAINTER = isCard
  ? ["--enable-gpu", `--use-angle=${ANGLE}`, "--ignore-gpu-blocklist"]
  : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"];
/** Painted so many times in a row. The looks take turns, and for each of them the quickest one counts. */
const [TIMES, TURNS] = isCard ? [1000, 5] : [2, 5];
const SCREENS = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: isCard ? 3 : 1.5 },
  desk: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: isCard ? 2 : 1 },
};
const asked = Object.keys(SCREENS).filter((name) => process.argv.includes(name));
/** What the page shows. In the last one, the mouse is on a row. Where that is a thing, it has come up and leans. */
const MOMENTS = [
  { says: "the page", state: {} },
  { says: "the dialog", state: { name: "Snake league" } },
  { says: "a row is up", state: {}, isUp: true },
];
const files = readdirSync("garden").filter((file) => file.endsWith(".ts"));
/** The first one is the page in flat colors, by the program that every app has. */
const LOOKS = ["board", ...files.map((file) => file.slice(0, -".ts".length))];

/** Runs in the page before anything else, and keeps what paints its last picture once more. */
function keepPicture() {
  const { prototype } = WebGL2RenderingContext;
  const paint = prototype.drawArraysInstanced;
  prototype.drawArraysInstanced = function draw(...shapes) {
    paint.apply(this, shapes);
    // The switch between the looks is a page of its own.
    if (this.canvas.getRootNode() === document) {
      window.again = (times) => {
        for (let time = 0; time < times; time++) {
          paint.apply(this, shapes);
        }
        // Whoever asks for a pixel waits until all of it is painted.
        this.readPixels(0, 0, 1, 1, this.RGBA, this.UNSIGNED_BYTE, new Uint8Array(4));
      };
    }
  };
}
async function open(context, look, { state, isUp = false }) {
  const page = await context.newPage();
  await page.goto(`http://127.0.0.1:3061/garden/index.html?look=${look}&shipped`);
  await page.locator("#app canvas:not([hidden])").waitFor();
  await page.evaluate(async (now) => {
    window.put(now);
    for (let frame = 0; frame < 3; frame++) {
      await new Promise(requestAnimationFrame);
    }
  }, state);
  if (isUp) {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    const { x, y, width, height } = await page.locator("#app [data-press]").first().boundingBox();
    await page.mouse.move(x + width * 0.8, y + height * 0.7);
    await page.waitForTimeout(500);
  }
  return page;
}

const browser = await chromium.launch({ args: PAINTER });
const session = await browser.newBrowserCDPSession();
/** In milliseconds. For a card, that's the time. Chrome's own painter says how long it has worked, without anybody else. */
async function worked() {
  if (isCard) {
    return performance.now();
  }
  const { processInfo } = await session.send("SystemInfo.getProcessInfo");
  return processInfo.find(({ type }) => type === "GPU").cpuTime * 1000;
}
for (const name of asked.length > 0 ? asked : Object.keys(SCREENS)) {
  const context = await browser.newContext({ ...SCREENS[name], reducedMotion: "reduce" });
  await context.addInitScript(keepPicture);
  console.log(`\n${name}, ${SCREENS[name].deviceScaleFactor} pixels each way for each of the page`);
  for (const moment of MOMENTS) {
    // One after the other: the mouse is only on the page in front.
    const pages = [];
    for (const look of LOOKS) {
      pages.push(await open(context, look, moment));
    }
    const costs = LOOKS.map(() => Number.POSITIVE_INFINITY);
    for (let turn = 0; turn < TURNS; turn++) {
      for (const [k, page] of pages.entries()) {
        await page.evaluate(() => window.again(0));
        const before = await worked();
        await page.evaluate((times) => window.again(times), TIMES);
        costs[k] = Math.min(costs[k], ((await worked()) - before) / TIMES);
      }
    }
    await Promise.all(pages.map((page) => page.close()));
    for (const [k, cost] of costs.entries()) {
      const says = k === 0 ? "flat colors" : LOOKS[k];
      console.log(
        `${moment.says.padEnd(12)}${says.padEnd(14)}${cost.toFixed(2).padStart(9)} ms  x ${(cost / costs[0]).toFixed(2)}`,
      );
    }
  }
  await context.close();
}
await browser.close();
