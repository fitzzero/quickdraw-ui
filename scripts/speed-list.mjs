// What a picture of the chat page costs while somebody uses it, with 20 chats and with 1,000, on a processor
// that is slowed down 4 times. Run it by hand while nothing else runs, and `bun run dev` before it:
// node scripts/speed-list.mjs
// For other numbers of chats: node scripts/speed-list.mjs 300 1000. With `--card`, the graphics card of
// this machine draws. Without it, Chrome's painter in software does, and that takes longer.
import { chromium } from "playwright";

const [SERVER, SLOWER, TIMES] = ["http://127.0.0.1:3061", 4, 2];
const asked = process.argv.slice(2);
const counts = asked.map(Number).filter((count) => count > 0);
const PAINTER = asked.includes("--card")
  ? ["--enable-gpu", "--use-angle=vulkan", "--ignore-gpu-blocklist"]
  : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"];
const MEMORY = ["--enable-precise-memory-info", "--js-flags=--max-semi-space-size=64"];

const sleep = (time) =>
  new Promise((then) => {
    setTimeout(then, time);
  });

/** Runs in the page before anything else: takes the time of every frame, and of every press. */
function watchFrames() {
  const seen = { pictures: [], quiet: [], presses: [], drawn: 0 };
  Object.assign(window, { seen });
  const { prototype } = WebGL2RenderingContext;
  const paint = prototype.drawArraysInstanced;
  prototype.drawArraysInstanced = function draw(...shapes) {
    seen.drawn++;
    paint.apply(this, shapes);
  };
  const ask = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (then) =>
    ask((time) => {
      const [start, before] = [performance.now(), seen.drawn];
      then(time);
      (seen.drawn > before ? seen.pictures : seen.quiet).push(performance.now() - start);
    });
  let start = 0;
  window.addEventListener("click", () => (start = performance.now()), { capture: true });
  window.addEventListener("click", () => seen.presses.push(performance.now() - start));
}

/** Pulls the page up by so many pixels, as a thumb does. A quick one lets it run on. */
async function pull(hand, pixels, steps) {
  const touch = (type, y) =>
    hand.send("Input.dispatchTouchEvent", {
      type: `touch${type}`,
      touchPoints: y === undefined ? [] : [{ x: 195, y }],
    });
  await touch("Start", 700);
  for (let step = 1; step <= steps; step++) {
    await touch("Move", 700 - (pixels * step) / steps);
    await sleep(8);
  }
  await touch("End");
}
const SCENES = {
  "a thumb reads": async (hand) => {
    for (let time = 0; time < 4; time++) {
      await pull(hand, 420, 14);
    }
  },
  // Each of them runs on for a while. Together, they go past all rows that there were at the beginning.
  "hard flicks": async (hand) => {
    for (let time = 0; time < 7; time++) {
      await pull(hand, 560, 5);
      await sleep(550);
    }
  },
  "a wheel": async (hand) => {
    const how = { x: 195, y: 500, yDistance: -20_000, speed: 12_000, gestureSourceType: "mouse" };
    await hand.send("Input.synthesizeScrollGesture", how);
  },
  "a jump": async (_hand, page) => {
    for (let time = 1; time <= 10; time++) {
      await page.locator(".v").evaluate((view, to) => {
        view.scrollTop = (to * 0.381 * view.scrollHeight) % view.scrollHeight;
      }, time);
      await sleep(120);
    }
  },
  "the dialog opens": async (_hand, page) => {
    for (let time = 0; time < 6; time++) {
      await page.getByRole("button", { name: "New" }).click();
      await sleep(120);
      await page.evaluate(() => (window.seen.isOpen = true));
      await page.keyboard.press("Escape");
      await sleep(120);
    }
  },
};

const at = (list, part) =>
  [...list].sort((a, b) => a - b)[Math.floor((list.length - 1) * part)] ?? 0;
const ms = (time) => `${time.toFixed(1)}`.padStart(6);

const browser = await chromium.launch({
  args: [...PAINTER, ...MEMORY, "--force-device-scale-factor=3"],
});
const all = new Map();
async function measure(count) {
  const context = await browser.newContext({
    ...{ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 },
    ...{ hasTouch: true, isMobile: true },
  });
  const page = await context.newPage();
  await page.addInitScript(watchFrames);
  await page.goto(`${SERVER}/chats/index.html?shipped&every=0&count=${count}`);
  await page.locator("canvas").waitFor();
  const hand = await context.newCDPSession(page);
  await hand.send("Emulation.setCPUThrottlingRate", { rate: SLOWER });
  const now = () =>
    page.evaluate(() => {
      const { pictures, quiet, presses } = window.seen;
      const heap = performance.memory.usedJSHeapSize;
      return { pictures, quiet, presses, heap, rows: document.querySelectorAll(".r").length };
    });
  /** Rows may still come, a few at a time. The page is at rest when no frame runs anymore. */
  const rest = async () => {
    let before = -1;
    for (let frames = 0; frames !== before; ) {
      await sleep(150);
      const { pictures, quiet } = await now();
      [before, frames] = [frames, pictures.length + quiet.length];
    }
  };
  for (const [name, scene] of Object.entries(SCENES)) {
    // Not at the very top, where a long list has rows on one side only.
    await page.locator(".v").evaluate((view) => view.scrollTo(0, view.scrollHeight / 4));
    await rest();
    await hand.send("HeapProfiler.collectGarbage");
    const before = await now();
    await scene(hand, page);
    await sleep(100);
    const after = await now();
    const key = `${name}|${count}`;
    const sum = all.get(key) ?? { pictures: [], quiet: [], presses: [], garbage: [], rows: 0 };
    const pictures = after.pictures.slice(before.pictures.length);
    sum.pictures.push(...pictures);
    sum.quiet.push(...after.quiet.slice(before.quiet.length));
    sum.presses.push(...after.presses.slice(before.presses.length));
    sum.garbage.push((after.heap - before.heap) / 1024 / Math.max(1, pictures.length));
    sum.rows = Math.max(sum.rows, after.rows);
    all.set(key, sum);
  }
  await context.close();
}
for (let time = 0; time < TIMES; time++) {
  for (const count of counts.length > 0 ? counts : [20, 1000]) {
    await measure(count);
  }
}
const page = await browser.newPage();
const card = await page.evaluate(() => {
  const gl = document.createElement("canvas").getContext("webgl2");
  const about = gl?.getExtension("WEBGL_debug_renderer_info");
  return about ? gl.getParameter(about.UNMASKED_RENDERER_WEBGL) : "nothing";
});
console.log(`Chrome ${browser.version()}, ${SLOWER} times slower, drawn by ${card}`);
console.log(
  "scene              chats  pictures   our work: half below, 95% below, most   KB each   rows",
);
for (const [key, { pictures, quiet, presses, garbage, rows }] of all) {
  const [name = "", count = ""] = key.split("|");
  const isPress = presses.length > 0;
  // Every second picture is the one of the dialog that closes again.
  const work = isPress ? presses.map((time, press) => time + (pictures[press * 2] ?? 0)) : pictures;
  const line = [ms(at(work, 0.5)), ms(at(work, 0.95)), ms(Math.max(0, ...work))].join("  ");
  console.log(
    `${name.padEnd(18)}${count.padStart(6)}${String(pictures.length).padStart(10)}` +
      `   ${line} ms   ${at(garbage, 0.5).toFixed(1).padStart(16)}   ${String(rows).padStart(4)}` +
      `   between pictures: ${quiet.length} frames, half below ${at(quiet, 0.5).toFixed(1)}`,
  );
}
await browser.close();
