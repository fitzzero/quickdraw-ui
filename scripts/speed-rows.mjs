// What a picture costs while rows are on their way: 48 of them, all in sight, and as many as fit on a phone. On this
// processor, and on one that is slowed down 4 times. At 120 Hz there are 8.3 ms for each. Run it by hand while nothing else
// runs, and `bun run dev` before it:
// node scripts/speed-rows.mjs
// The rows take four seconds here, so that there are enough such pictures. It's the time that the page's own thread works on
// one, whatever other programs do meanwhile: ours, and then all that Chrome does for it there, such as working out where the
// elements are now. The graphics card isn't in it, and neither is Chrome's painter in software.
import { chromium } from "playwright";

const [SERVER, ROWS] = ["http://127.0.0.1:3061", 48];
const SCREENS = {
  "48 rows": { width: 390, height: 200 + ROWS * 58 },
  "a phone": { width: 390, height: 844 },
};
const CATEGORIES = ["toplevel", "blink", "cc", "devtools.timeline"];

const sleep = (time) =>
  new Promise((then) => {
    setTimeout(then, time);
  });
/** So many of them are below that, such as half of them. */
const below = (part, all) =>
  (all.toSorted((a, b) => a - b)[Math.floor((all.length - 1) * part)] ?? 0).toFixed(1).padStart(7);

/** All that Chrome says about its threads while something happens. */
async function trace(hand, what) {
  const events = [];
  const add = ({ value }) => events.push(...value);
  hand.on("Tracing.dataCollected", add);
  const traceConfig = { includedCategories: CATEGORIES };
  await hand.send("Tracing.start", { traceConfig, transferMode: "ReportEvents" });
  await what();
  const done = new Promise((then) => {
    hand.once("Tracing.tracingComplete", then);
  });
  await hand.send("Tracing.end");
  await done;
  return events;
}
/** For each frame in which we did something: how long that was, and how long the whole frame, in milliseconds. */
function framesIn(events) {
  const isIn = (inner, outer) =>
    inner.tid === outer.tid && inner.ts >= outer.ts && inner.ts < outer.ts + outer.dur;
  const calls = events.filter(({ name, ph }) => name === "FunctionCall" && ph === "X");
  return events
    .filter(({ name }) => name === "ProxyMain::BeginMainFrame")
    .map((frame) => {
      const own = calls.filter((call) => isIn(call, frame));
      const ours = own.reduce((sum, { tdur = 0 }) => sum + tdur, 0);
      return { ours: ours / 1000, all: (frame.tdur ?? 0) / 1000 };
    })
    .filter(({ ours }) => ours > 0.1);
}

const browser = await chromium.launch({
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
console.log(
  `Chrome ${browser.version()}. In ms for each picture: half are below the first number,`,
);
console.log("95% below the second.\n");
console.log("on       processor        rows  pictures            ours     the whole frame");
for (const [screen, viewport] of Object.entries(SCREENS)) {
  for (const slower of [1, 4]) {
    const context = await browser.newContext({ viewport });
    const page = await context.newPage();
    await page.goto(`${SERVER}/scores/index.html?shipped&every=0&count=${ROWS}&moves=4000`);
    await page.locator("canvas").waitFor();
    const hand = await context.newCDPSession(page);
    await hand.send("Emulation.setCPUThrottlingRate", { rate: slower });
    const frames = [];
    let rows = 0;
    for (let time = 0; time < 2; time++) {
      await page.evaluate(() => document.querySelector("button")?.click());
      await sleep(600);
      rows = await page.locator('.r>[style*="translate"]').count();
      frames.push(...framesIn(await trace(hand, () => sleep(3000))));
      await sleep(1000);
    }
    const [ours, all] = [frames.map((one) => one.ours), frames.map((one) => one.all)];
    console.log(
      `${screen}  ${(slower === 1 ? "this one" : `${slower} times slower`).padEnd(15)}` +
        `${String(rows).padStart(5)}${String(frames.length).padStart(9)}  ` +
        `${below(0.5, ours)}${below(0.95, ours)}    ${below(0.5, all)}${below(0.95, all)}`,
    );
    await context.close();
  }
}
await browser.close();
