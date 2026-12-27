// What a picture of a large board costs while somebody zooms, pushes the board, carries ten pages at once and types a name:
// 48 pages with 800 boxes, on a processor that is slowed down 4 times. Run it by hand while nothing else runs, and `bun run dev`
// before it: node scripts/speed-pictures.mjs
// With `--card`, the graphics card of this machine draws. Without one, Chrome's painter in software would take most
// of the time. So each call that draws has nothing to draw then, and only our own work is measured.
// For other numbers of pages: node scripts/speed-pictures.mjs 12 96. With `--phone`, in the window of a phone.
import { chromium } from "playwright";

const [SERVER, SLOWER] = ["http://127.0.0.1:3061", 4];
const asked = process.argv.slice(2);
const counts = asked.map(Number).filter((count) => count > 0);
const [isPhone, hasCard] = ["--phone", "--card"].map((word) => asked.includes(word));
const [WINDOW, DENSITY] = isPhone
  ? [{ width: 390, height: 780 }, 3]
  : [{ width: 1440, height: 900 }, 1];
const ANGLE = process.platform === "darwin" ? "metal" : "vulkan";
const PAINTER = hasCard
  ? ["--enable-gpu", `--use-angle=${ANGLE}`, "--ignore-gpu-blocklist"]
  : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"];

/** The board: rows of pages with a heading at the left of each, as somebody would draw an app. */
function boardOf(count) {
  const line = "Water the basil before it gets too warm, and leave the cactus alone until May";
  const card = (k) => `    Card ${k}: row
      Photo: picture, 56 x 56
      Words: rest
        Who: text "Somebody you know well"
        What: text "${line}"`;
  const page = (name, isDesk) => `${name}: screen, ${isDesk ? "1280 x 800" : "390 x 844"}
  Head: 56 high, row
    Title: title "What needs water today", rest
    New: button "Add a plant"
  List: rest
${[1, 2].map(card).join("\n")}
  Note: text "${line}"`;
  const [across, places, notes] = [8, {}, []];
  const pages = Array.from({ length: count }, (_, k) => {
    const [row, column] = [Math.floor(k / across), k % across];
    const name = `Page ${k + 1}`;
    places[name] = [Math.floor(column / 2) * 1950 + (column % 2) * 1340, row * 1100];
    if (column === 0) {
      const says = `${row + 1} Plants\\nEverything that one can do with them`.replace("\\n", "\n");
      notes.push({ id: `h${row}`, says, at: [-460, row * 1100] });
    }
    return page(name, column % 2 === 0);
  });
  return { n: 0, text: `${pages.join("\n\n")}\n`, beside: { places, notes } };
}

/** Runs in the page before anything else: how long every frame of ours takes, and when it began. */
function watchFrames(isDrawn) {
  const seen = { frames: [], events: 0 };
  Object.assign(window, { seen });
  const { prototype } = WebGL2RenderingContext;
  const paint = prototype.drawArraysInstanced;
  prototype.drawArraysInstanced = function draw(mode, first, count, shapes) {
    paint.call(this, mode, first, count, isDrawn ? shapes : 0);
  };
  const ask = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (then) =>
    ask((time) => {
      const start = performance.now();
      then(time);
      seen.frames.push({ time, took: performance.now() - start + seen.events });
      seen.events = 0;
    });
}
/** One of these events in each frame. What we do right when it comes belongs to our work as well. */
function sendEach({ kind, type, all }) {
  const canvas = document
    .getElementById("board")
    .firstElementChild.shadowRoot.querySelector("canvas");
  const own = window.setTimeout.bind(window);
  return new Promise((done) => {
    let k = 0;
    const channel = new MessageChannel();
    const next = () => {
      if (k === all.length) {
        own(done, 300);
        return;
      }
      const start = performance.now();
      const how = { ...all[k++], bubbles: true, cancelable: true };
      canvas.dispatchEvent(new window[kind](type, how));
      window.seen.events += performance.now() - start;
      const { length } = window.seen.frames;
      const wait = () => {
        // The next step comes once a picture has shown this one.
        if (window.seen.frames.length > length) {
          next();
        } else {
          own(wait, 1);
        }
      };
      own(wait, 1);
    };
    channel.port1.onmessage = next;
    channel.port2.postMessage(0);
  });
}
/** The wheel, right where a hand would be. */
const turnWheel = (page, steps, isZoom) => {
  const at = { clientX: WINDOW.width / 2 - 40, clientY: WINDOW.height / 2 - 60 };
  const all = steps.map(([deltaX, deltaY]) => ({ ...at, deltaX, deltaY, ctrlKey: isZoom }));
  return page.evaluate(sendEach, { kind: "WheelEvent", type: "wheel", all });
};
/** The mouse goes down at the first of these points, along all of them, and up again at the last one. */
const pull = async (page, points) => {
  await page.mouse.move(...points[0]);
  await clear(page);
  await page.mouse.down();
  const all = points.map(([clientX, clientY]) => ({ clientX, clientY, pointerId: 1, buttons: 1 }));
  await page.evaluate(sendEach, { kind: "PointerEvent", type: "pointermove", all });
  await page.mouse.move(...points.at(-1));
  await page.mouse.up();
};
const middleOf = async (page, name) => {
  const { x, y, wide, high } = await page.evaluate((at) => window.board.where(at), name);
  return [x + wide / 2, y + high / 2];
};
const times = (count, step) => Array.from({ length: count }, (_, k) => step(k));
/** A hand that pushes goes round in a circle, so that it always comes back. */
const round = (far) => (k) => [
  Math.cos((k / 120) * Math.PI * 2) * far,
  Math.sin((k / 120) * Math.PI * 2) * far,
];
const TYPING = "types a name";
/** Over all the other pages, so there is hardly any free place near. */
const carry = async (page) => {
  const [x, y] = await middleOf(page, "Page 3");
  await pull(
    page,
    times(150, (k) => [x + 260 * Math.sin(k / 24), y + k * 1.6]),
  );
  await page.keyboard.press("Control+z");
  await page.keyboard.press("Escape");
};
const SCENES = {
  // From the whole board to one page, and back.
  zooms: (page) =>
    turnWheel(page, [...times(150, () => [0, -3.4]), ...times(150, () => [0, 3.4])], true),
  "pushes, far away": (page) => turnWheel(page, times(150, round(9)), false),
  "pushes, near": async (page) => {
    await page.evaluate(() => window.board.look("Page 1"));
    await page.waitForTimeout(900);
    await clear(page);
    await turnWheel(page, times(150, round(9)), false);
  },
  "carries one": async (page) => {
    await page.evaluate(() => window.board.look("all"));
    await page.waitForTimeout(900);
    await carry(page);
  },
  "carries ten": async (page) => {
    await page.keyboard.down("Shift");
    for (const k of times(10, (one) => one)) {
      await page.mouse.click(...(await middleOf(page, `Page ${k + 1}`)));
    }
    await page.keyboard.up("Shift");
    await carry(page);
  },
  [TYPING]: async (page) => {
    await page.evaluate(() => window.board.look("all"));
    await page.waitForTimeout(900);
    const { x, y, wide, high } = await page.evaluate(() => window.board.where("Page 1"));
    await page.mouse.click(x + wide / 2, y + high * 0.95);
    await page.keyboard.press("Enter");
    await clear(page);
    await page.keyboard.type("What grows here", { delay: 40 });
    await page.keyboard.press("Enter");
  },
};
const clear = (page) => page.evaluate(() => (window.seen.frames.length = 0));

/** So many of them are below that, such as half of them, or all. */
const below = (part, list) =>
  [...list].sort((a, b) => a - b)[Math.floor((list.length - 1) * part)] ?? 0;
const browser = await chromium.launch({
  args: [...PAINTER, "--no-sandbox", `--force-device-scale-factor=${DENSITY}`],
});
async function measure(count) {
  const context = await browser.newContext({ viewport: WINDOW, deviceScaleFactor: DENSITY });
  const page = await context.newPage();
  await page.addInitScript(watchFrames, hasCard);
  await page.addInitScript(
    (kept) => {
      localStorage.setItem("quickdraw-board", kept);
    },
    JSON.stringify(boardOf(count)),
  );
  await page.goto(`${SERVER}/board/index.html`);
  await page.waitForFunction(() => window.board?.where("Page 1") !== undefined);
  // The letters that it doesn't need yet come while nothing happens.
  await page.waitForTimeout(1500);
  const hand = await context.newCDPSession(page);
  await hand.send("Emulation.setCPUThrottlingRate", { rate: SLOWER });
  const found = [];
  for (const [name, scene] of Object.entries(SCENES)) {
    await clear(page);
    await scene(page);
    found.push([name, await page.evaluate(() => window.seen.frames)]);
  }
  await context.close();
  return found;
}
/**
 * A picture is late when the screen could have shown another one before it. That's only for whatever moves all the
 * time. Between two letters that somebody types, nothing has to come.
 */
const lateIn = (frames) =>
  frames.filter(({ time }, k) => {
    const gap = time - (frames[k - 1]?.time ?? time);
    // After a longer break, nobody has waited for it.
    return gap > 25 && gap < 200;
  }).length;

const about = await browser.newPage();
const card = await about.evaluate(() => {
  const gl = document.createElement("canvas").getContext("webgl2");
  const known = gl?.getExtension("WEBGL_debug_renderer_info");
  return known ? gl.getParameter(known.UNMASKED_RENDERER_WEBGL) : "nothing";
});
console.log(`Chrome ${browser.version()}, ${SLOWER} times slower, drawn by ${card}`);
console.log(`${WINDOW.width} x ${WINDOW.height}, ${DENSITY} pixels each\n`);
const cell = (value) => value.toFixed(2).padStart(8);
console.log(
  `${"somebody".padEnd(20)}${"pages".padStart(6)}${"pictures".padStart(10)}${"late".padStart(6)}` +
    `    our work in ms: half, 95 of 100, the most`,
);
for (const count of counts.length > 0 ? counts : [48]) {
  for (const [name, frames] of await measure(count)) {
    const took = frames.map((frame) => frame.took);
    console.log(
      `${name.padEnd(20)}${String(count).padStart(6)}${String(frames.length).padStart(10)}` +
        `${String(name === TYPING ? "-" : lateIn(frames)).padStart(6)}` +
        `    ${[0.5, 0.95, 1].map((part) => cell(below(part, took))).join("")}`,
    );
  }
}
await browser.close();
