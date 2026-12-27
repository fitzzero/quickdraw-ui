// What a picture of each look costs on the graphics card, beside the same page in flat colors, as every app has it. Run
// it by hand while nothing else runs, and `bun run dev` before it: node scripts/speed-looks.mjs --card
// It paints each picture many times over, so nothing else that a browser does is in the numbers. Without `--card`,
// Chrome's painter in software does it. That one goes through all of a program for every pixel, where a card skips what
// it doesn't need, so there a look costs more. On a machine that has other work, give it one processor:
// taskset -c 3 node scripts/speed-looks.mjs
import { readdirSync } from "node:fs";
import { chromium } from "playwright";

const isCard = process.argv.includes("--card");
const PAINTER = isCard
  ? ["--enable-gpu", "--use-angle=vulkan", "--ignore-gpu-blocklist"]
  : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"];
/** Painted so many times in a row, and that as often for each. The one in the middle counts. */
const [TIMES, TURNS] = isCard ? [200, 5] : [2, 3];
const SCREENS = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: isCard ? 3 : 1.5 },
  desk: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: isCard ? 2 : 1 },
};
const MOMENTS = { "the page": {}, "the dialog": { name: "Snake league" } };
/** The first one is the page in flat colors, by the program that every app has. */
const FLAT = "board";
const files = readdirSync("garden").filter((file) => file.endsWith(".ts"));
const LOOKS = [FLAT, ...files.map((file) => file.slice(0, -".ts".length))];

/** Runs in the page before anything else, and keeps what paints its last picture once more. */
function keepPicture() {
  const { prototype } = WebGL2RenderingContext;
  const paint = prototype.drawArraysInstanced;
  prototype.drawArraysInstanced = function draw(...shapes) {
    paint.apply(this, shapes);
    // The switch between the looks is a page of its own.
    if (this.canvas.getRootNode() === document) {
      window.again = (times) => {
        const start = performance.now();
        for (let time = 0; time < times; time++) {
          paint.apply(this, shapes);
        }
        // Whoever asks for a pixel waits until all of it is painted.
        this.readPixels(0, 0, 1, 1, this.RGBA, this.UNSIGNED_BYTE, new Uint8Array(4));
        return (performance.now() - start) / times;
      };
    }
  };
}
async function show(page, look, state) {
  await page.evaluate(
    async ([file, now]) => {
      window.put(now);
      await window.dress(file, 1);
      for (let frame = 0; frame < 3; frame++) {
        await new Promise(requestAnimationFrame);
      }
      window.again(1);
    },
    [look, state],
  );
}
const middle = (costs) => [...costs].sort((a, b) => a - b)[Math.floor(costs.length / 2)];

const browser = await chromium.launch({ args: PAINTER });
for (const [name, screen] of Object.entries(SCREENS)) {
  const page = await browser.newPage({ ...screen, reducedMotion: "reduce" });
  await page.addInitScript(keepPicture);
  await page.goto("http://127.0.0.1:3061/garden/index.html?shipped");
  await page.locator("#app canvas:not([hidden])").waitFor();
  const costs = new Map();
  for (let turn = 0; turn < TURNS; turn++) {
    for (const [moment, state] of Object.entries(MOMENTS)) {
      for (const look of LOOKS) {
        await show(page, look, state);
        const cost = await page.evaluate((times) => window.again(times), TIMES);
        const key = `${moment}|${look}`;
        costs.set(key, [...(costs.get(key) ?? []), cost]);
      }
    }
  }
  await page.close();
  console.log(`\n${name}, ${screen.deviceScaleFactor} pixels each way for each of the page`);
  for (const [key, all] of costs) {
    const [moment, look] = key.split("|");
    const [cost, flat] = [middle(all), middle(costs.get(`${moment}|${FLAT}`))];
    const says = look === FLAT ? "flat colors" : look;
    console.log(
      `${moment.padEnd(12)}${says.padEnd(14)}${cost.toFixed(2).padStart(9)} ms  x ${(cost / flat).toFixed(2)}`,
    );
  }
}
await browser.close();
