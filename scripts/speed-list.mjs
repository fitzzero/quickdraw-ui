// What a picture of the chat page costs while somebody uses it, with 20 chats and with 1,000, on a processor
// that is slowed down 4 times. Run it by hand while nothing else runs, and `bun run dev` before it:
// node scripts/speed-list.mjs
// For other numbers of chats: node scripts/speed-list.mjs 300 1000. With `--faces`, it measures each of them once more
// with faces in the rows. With `--card`, the graphics card of this machine draws. Without it, Chrome's painter in
// software does, and that takes longer.
import { chromium } from "playwright";

const [SERVER, SLOWER, TIMES] = ["http://127.0.0.1:3061", 4, 2];
const asked = process.argv.slice(2);
const counts = asked.map(Number).filter((count) => count > 0);
/** What it measures side by side: without faces, and with them. */
const FACES = asked.includes("--faces") ? [false, true] : [false];
const ANGLE = process.platform === "darwin" ? "metal" : "vulkan";
const PAINTER = asked.includes("--card")
  ? ["--enable-gpu", `--use-angle=${ANGLE}`, "--ignore-gpu-blocklist"]
  : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"];
const MEMORY = ["--enable-precise-memory-info"];

const sleep = (time) =>
  new Promise((then) => {
    setTimeout(then, time);
  });

/** Runs in the page before anything else: how long every frame and every press takes, and what garbage it makes. */
function watchFrames() {
  const seen = { pictures: [], quiet: [], presses: [], drawn: 0 };
  Object.assign(window, { seen });
  const { prototype } = WebGL2RenderingContext;
  const paint = prototype.drawArraysInstanced;
  prototype.drawArraysInstanced = function draw(...shapes) {
    seen.drawn++;
    paint.apply(this, shapes);
  };
  const used = () => performance.memory.usedJSHeapSize;
  /** Asking for the memory takes time as well. So it comes before the clock starts, and after it stops. */
  const begin = () => {
    const before = used();
    const start = performance.now();
    return () => {
      const took = performance.now() - start;
      return { took, made: (used() - before) / 1024 };
    };
  };
  const ask = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (then) =>
    ask((time) => {
      const { drawn } = seen;
      const end = begin();
      then(time);
      const cost = end();
      (seen.drawn > drawn ? seen.pictures : seen.quiet).push(cost);
    });
  let end = begin();
  window.addEventListener("click", () => (end = begin()), { capture: true });
  window.addEventListener("click", () => seen.presses.push(end()));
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

/** So many of them are below that, such as half of them, or all. */
const below = (part, costs, key) =>
  costs.map((cost) => cost[key]).sort((a, b) => a - b)[Math.floor((costs.length - 1) * part)] ?? 0;
const cells = (parts, costs, key) =>
  parts.map((part) => below(part, costs, key).toFixed(1).padStart(7)).join("");
const both = (one, other = { took: 0, made: 0 }) => ({
  took: one.took + other.took,
  made: one.made + other.made,
});

const browser = await chromium.launch({
  args: [...PAINTER, ...MEMORY, "--force-device-scale-factor=3"],
});
const all = new Map();
async function measure(count, hasFaces) {
  const context = await browser.newContext({
    ...{ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 },
    ...{ hasTouch: true, isMobile: true },
  });
  const page = await context.newPage();
  await page.addInitScript(watchFrames);
  const faces = hasFaces ? "&faces" : "";
  await page.goto(`${SERVER}/chats/index.html?shipped&every=0&count=${count}${faces}`);
  await page.locator("canvas").waitFor();
  const hand = await context.newCDPSession(page);
  await hand.send("Emulation.setCPUThrottlingRate", { rate: SLOWER });
  const now = () =>
    page.evaluate(() => {
      const { pictures, quiet, presses } = window.seen;
      return { pictures, quiet, presses, rows: document.querySelectorAll(".r").length };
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
    const key = `${name}|${count}${hasFaces ? " + faces" : ""}`;
    const sum = all.get(key) ?? { pictures: [], quiet: [], presses: [], rows: 0 };
    for (const what of ["pictures", "quiet", "presses"]) {
      sum[what].push(...after[what].slice(before[what].length));
    }
    sum.rows = Math.max(sum.rows, after.rows);
    all.set(key, sum);
  }
  await context.close();
}
for (let time = 0; time < TIMES; time++) {
  for (const count of counts.length > 0 ? counts : [20, 1000]) {
    for (const hasFaces of FACES) {
      await measure(count, hasFaces);
    }
  }
}
const page = await browser.newPage();
const card = await page.evaluate(() => {
  const gl = document.createElement("canvas").getContext("webgl2");
  const about = gl?.getExtension("WEBGL_debug_renderer_info");
  return about ? gl.getParameter(about.UNMASKED_RENDERER_WEBGL) : "nothing";
});
const WIDE = FACES.length > 1 ? 14 : 6;
console.log(`Chrome ${browser.version()}, ${SLOWER} times slower, drawn by ${card}`);
console.log("Our work for a picture: half are below the first number, 95% below the second.\n");
console.log(
  `${"scene".padEnd(18)}${"chats".padStart(WIDE)}${"rows".padStart(6)}${"pictures".padStart(10)}` +
    `${"ms, and the most".padStart(23)}${"KB of garbage".padStart(16)}   between two pictures`,
);
for (const [key, { pictures, quiet, presses, rows }] of all) {
  const [name = "", count = ""] = key.split("|");
  // A press opens the dialog, and every second picture is the one of it that closes again.
  const work =
    presses.length > 0 ? presses.map((press, k) => both(press, pictures[k * 2])) : pictures;
  const between = `${quiet.length} frames,${cells([0.5], quiet, "took")} ms,${cells([0.5], quiet, "made")} KB`;
  console.log(
    `${name.padEnd(18)}${count.padStart(WIDE)}${String(rows).padStart(6)}${String(work.length).padStart(10)}` +
      `  ${cells([0.5, 0.95, 1], work, "took")}  ${cells([0.5, 0.95], work, "made")}   ` +
      (quiet.length > 0 ? between : "nothing"),
  );
}
await browser.close();
