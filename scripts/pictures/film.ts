// The film at the top of the README: somebody draws the small app on a board, it wears three looks, and it runs. The board is
// the one of the lab. The app is the one in demo/dinner, and only its last line is another one here, so that it can change
// its look. Time stands still between two pictures, so the film is smooth however long each of them takes.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Plugin } from "esbuild";
import type { Browser, CDPSession, Locator, Page } from "playwright";
import { ffmpeg } from "./ffmpeg";
import { type Code, openCode } from "./lab";

const WINDOW = { width: 960, height: 540 };
/** So many pixels of the film for each one of the page. */
const DENSITY = 1.5;
const EACH = 1000 / 30;

/** An arrow that goes where the mouse goes, because no picture of a page shows one. And a few words about what one sees. */
const ARROW = `<svg id="arrow" viewBox="0 0 24 24" style="position:fixed;left:0;top:0;z-index:99;width:26px;height:26px;
  pointer-events:none;filter:drop-shadow(0 1px 2px #0006)"><path d="M4 2l15 11.5-6.6.9-3.4 6.1z" fill="#111"
  stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
const WORDS = `<p id="says" style="position:fixed;z-index:98;left:36px;top:210px;width:210px;margin:0;pointer-events:none;
  user-select:none;font:600 27px/34px Inter,sans-serif;color:#17181b"></p>`;
const withArrow = (html: string): string => html.replace("</body>", `${ARROW}${WORDS}</body>`);
/** Runs in the page. */
function follow(): void {
  const arrow = document.getElementById("arrow") as unknown as SVGElement;
  addEventListener(
    "pointermove",
    ({ clientX, clientY }) => {
      arrow.style.transform = `translate(${clientX - 4}px, ${clientY - 2}px)`;
    },
    { capture: true, passive: true },
  );
}

/** Quick in the middle, and slow at both ends. */
const eased = (part: number): number => part * part * (3 - 2 * part);

class Camera {
  readonly page: Page;
  readonly pictures: Buffer[] = [];
  private readonly chrome: CDPSession;
  private at: readonly [number, number] = [0, 0];
  constructor(page: Page, chrome: CDPSession) {
    [this.page, this.chrome] = [page, chrome];
  }
  static async at(page: Page): Promise<Camera> {
    await page.evaluate(follow);
    return new Camera(page, await page.context().newCDPSession(page));
  }

  /** So many pictures while nothing else happens. */
  async hold(count: number, each?: (part: number) => Promise<unknown>): Promise<void> {
    for (let k = 1; k <= count; k++) {
      await each?.(k / count);
      await this.page.clock.runFor(EACH);
      // Without this, Chrome counts in pixels of the page, and leaves out what a sharper screen shows.
      const clip = { x: 0, y: 0, ...WINDOW, scale: DENSITY };
      const how = { format: "png", optimizeForSpeed: true, clip } as const;
      const { data } = await this.chrome.send("Page.captureScreenshot", how);
      this.pictures.push(Buffer.from(data, "base64"));
    }
  }
  async move(x: number, y: number, count: number): Promise<void> {
    const [fromX, fromY] = this.at;
    await this.hold(count, (part) => {
      const by = eased(part);
      this.at = [fromX + (x - fromX) * by, fromY + (y - fromY) * by];
      return this.page.mouse.move(...this.at);
    });
  }
  /** Puts it there before the film begins. */
  async begin(x: number, y: number): Promise<void> {
    this.at = [x, y];
    await this.page.mouse.move(x, y);
  }
  async press(x: number, y: number, count: number): Promise<void> {
    await this.move(x, y, count);
    await this.page.mouse.down();
    await this.hold(2);
    await this.page.mouse.up();
  }
  async pull(x: number, y: number, count: number): Promise<void> {
    await this.page.mouse.down();
    await this.move(x, y, count);
    await this.page.mouse.up();
  }
  /** So many letters with each picture. */
  async type(words: string, letters = 1): Promise<void> {
    for (let k = 0; k < words.length; k += letters) {
      await this.page.keyboard.type(words.slice(k, k + letters));
      await this.hold(1);
    }
    await this.page.keyboard.press("Enter");
  }
  async say(words: string): Promise<void> {
    await this.page.evaluate((text) => {
      (document.getElementById("says") as HTMLElement).textContent = text;
    }, words);
  }
}

interface Rect {
  readonly x: number;
  readonly y: number;
  readonly wide: number;
  readonly high: number;
}
/** So far from the upper edge, the page begins. */
const TOP = 112;
/** Somebody draws the page. Says where it stands in the window at the end. */
async function draw(camera: Camera): Promise<Rect> {
  const { page } = camera;
  const where = (at: string): Promise<Rect> =>
    page.evaluate((path) => {
      const { board } = window as unknown as { board: { where: (at: string) => Rect } };
      return board.where(path);
    }, at);
  /** A point in a box: 0 is its left or upper edge, and 1 the other one. */
  const inside = async (
    at: string,
    across: number,
    down = 0.5,
  ): Promise<readonly [number, number]> => {
    const { x, y, wide, high } = await where(at);
    return [x + wide * across, y + high * down];
  };
  const button = async (name: string): Promise<readonly [number, number]> => {
    const box = await page.getByRole("button", { name, exact: true }).last().boundingBox();
    const { x, y, width, height } = box ?? { x: 0, y: 0, width: 0, height: 0 };
    return [x + width / 2, y + height / 2];
  };
  await camera.begin(300, 330);
  await camera.say("Draw a page.");
  await camera.hold(4);
  await camera.move(390, 105, 7);
  // Only now, because the tool shows a page wherever the hand is, and that would lie over the words.
  await page.keyboard.press("p");
  await camera.pull(560, 440, 10);
  await camera.hold(2);
  await camera.type("Dinner", 2);
  await camera.hold(3);
  // Nearer, at its upper edge.
  await camera.move(...(await inside("Dinner", 0.5, 0)), 4);
  await page.keyboard.down("Control");
  await camera.hold(8, () => page.mouse.wheel(0, -31));
  await page.keyboard.up("Control");
  // What a tool says about itself stands below the bar, so the page begins a bit lower.
  const { y: top } = await where("Dinner");
  await camera.hold(4, () => page.mouse.wheel(0, (top - TOP) / 4));
  // While the hand goes on, the board flies to exactly 100%. So the page is as large as in the app.
  await page.keyboard.press("0");
  // The title has no key, but a place behind the three dots.
  const more = page.getByRole("toolbar", { name: "Tools" }).getByRole("button", { name: "More" });
  const dots = await more.boundingBox();
  await camera.press((dots?.x ?? 0) + 18, (dots?.y ?? 0) + 18, 6);
  await camera.hold(2);
  await camera.press(...(await button("Title")), 4);
  const { x, y, wide } = await where("Dinner");
  await camera.press(x + 60, y + 26, 6);
  await camera.type("What do we eat tonight?", 2);
  await camera.hold(3);
  await page.keyboard.press("b");
  await camera.move(x + 12, y + 48, 4);
  // As high as a row with a button is by itself, and not as its neighbors.
  await page.keyboard.down("Alt");
  await camera.pull(x + wide - 12, y + 104, 8);
  await page.keyboard.up("Alt");
  await camera.hold(2);
  await page.keyboard.press("t");
  await camera.press(...(await inside("Dinner.Box", 0.15)), 4);
  await camera.type("Soup", 2);
  await camera.hold(1);
  await page.keyboard.press("u");
  await camera.press(...(await inside("Dinner.Box", 0.9)), 5);
  await camera.type("Me too", 3);
  await camera.hold(2);
  await page.keyboard.press("t");
  await camera.press(...(await inside("Dinner.Box", 0.7)), 4);
  await camera.type("2", 1);
  await camera.hold(2);
  await page.keyboard.press("f");
  await camera.press(x + 120, y + 150, 5);
  await camera.type("Something else?", 2);
  await camera.move(x + wide + 40, y + 230, 6);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await camera.hold(8);
  return where("Dinner");
}
/** What lies around the page in each look, and the color of the words beside it. */
const AROUND = [
  ["#ebe8e1", "#17181b"],
  ["#ebe8e0", "#23262d"],
  ["#090a14", "#e9ebff"],
] as const;
/** The same page wears three looks, and then somebody uses it. */
async function run(camera: Camera): Promise<void> {
  const { page } = camera;
  const wear = async (at: number): Promise<void> => {
    await page.evaluate((k) => {
      const { playing, looks } = window as unknown as {
        playing: { wear: (look: unknown) => void };
        looks: readonly unknown[];
      };
      playing.wear(looks[k]);
    }, at);
    const [from, to] = [AROUND[at - 1], AROUND[at]].map((one) => one ?? AROUND[0]);
    await camera.hold(9, (part) =>
      page.evaluate(
        ([before, after, by]) => {
          const mix = (k: number): string =>
            `color-mix(in srgb, ${after[k]} ${by * 100}%, ${before[k]})`;
          document.body.style.background = mix(0);
          (document.getElementById("says") as HTMLElement).style.color = mix(1);
        },
        [from ?? AROUND[0], to ?? AROUND[0], part] as const,
      ),
    );
  };
  const middleOf = async (of: Locator): Promise<readonly [number, number]> => {
    const { x, y, width, height } = (await of.boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 };
    return [x + width / 2, y + height / 2];
  };
  const pancakes = page.getByRole("listitem").filter({ hasText: "Pancakes" });
  await camera.say("Give it a look.");
  await camera.hold(15);
  await wear(1);
  await camera.hold(16);
  await wear(2);
  await camera.hold(14);
  await camera.say("It runs.");
  await camera.press(...(await middleOf(page.getByRole("textbox"))), 8);
  await camera.type("Pancakes", 2);
  await camera.hold(4);
  // With the last vote, the pancakes glide over the soup. That's the best moment of all, so it gets the most time.
  for (const wait of [6, 41]) {
    await camera.press(...(await middleOf(pancakes.getByRole("button"))), 7);
    await camera.hold(wait);
  }
}

/** The small app, as it is but for its last line: here, somebody else can put another look on it. */
function appCode(): string {
  const code = readFileSync("demo/dinner/main.ts", "utf8");
  const last = /^play\((.+), dinner, \{ skin: .+ \}\);$/m;
  if (!last.test(code)) {
    throw new Error("The last line of demo/dinner/main.ts isn't what the film expects.");
  }
  const own =
    "Object.assign(window, { looks, playing: play($1, dinner, { skin: looks[0] ?? bones }) });";
  return `import { looks } from "../../scripts/pictures/looks";\n${code.replace(last, own)}`;
}

/** On a board, nothing has a scroll bar. So here the page has no room for one either, and nothing moves when it takes over. */
const noScrollBar: Plugin = {
  name: "a page that doesn't scroll",
  setup: ({ onLoad }) =>
    onLoad({ filter: /dinner.drawing\.ts$/ }, ({ path }) => ({
      contents: readFileSync(path, "utf8").replace("screen.scrolls(", "screen("),
      loader: "ts",
    })),
};

/** Opens a page in a window of its own, in which time stands still. */
async function open(browser: Browser, code: Code): Promise<Camera> {
  const context = await browser.newContext({
    ...{ viewport: WINDOW, deviceScaleFactor: DENSITY, colorScheme: "light" },
  });
  await context.clock.install({ time: 0 });
  const page = await openCode(context, { ...code, html: withArrow(code.html) });
  // However long it took to open, that's later.
  await page.clock.pauseAt(60_000);
  await page.clock.runFor(500);
  return Camera.at(page);
}

export async function film(browser: Browser, folder: string): Promise<void> {
  const drawing = await open(browser, {
    html: readFileSync("demo/board/index.html", "utf8"),
    // It begins with an empty board, as with `?new`.
    code: `history.replaceState(null, "", "?new");\n${readFileSync("demo/board/main.ts", "utf8")}`,
    folder: "demo/board",
  });
  const { x, y, wide } = await draw(drawing);
  const running = await open(browser, {
    html: `<!doctype html><html lang="en"><meta charset="utf-8" />
      <body style="margin:0;overflow:hidden;background:${AROUND[0][0]}">
      <div id="app" style="position:absolute;left:${x}px;top:${y}px;width:${wide}px;height:844px;
        border-radius:7px;box-shadow:0 1px 8px #0002"></div>
      <script type="module" src="main.js"></script></body></html>`,
    code: appCode(),
    folder: "demo/dinner",
    plugins: [noScrollBar],
  });
  await running.begin(x + wide + 40, y + 230);
  await run(running);
  write(drawing.pictures, running.pictures, folder);
}

/** One picture goes over into the next in so many. */
const FADE = 7;
/** Both parts as one film, which begins anew when it ends, and one picture of it for whoever wants no motion. */
function write(first: readonly Buffer[], second: readonly Buffer[], folder: string): void {
  const home = mkdtempSync(join(tmpdir(), "film-"));
  try {
    for (const [part, pictures] of [first, second].entries()) {
      pictures.forEach((one, k) => writeFileSync(join(home, `${part}-${k}.png`), one));
    }
    const rate = String(1000 / EACH);
    const inputs = [0, 1].flatMap((part) => [
      "-framerate",
      rate,
      "-i",
      join(home, `${part}-%d.png`),
    ]);
    const over = `xfade=transition=fade:duration=${(FADE * EACH) / 1000}:offset=${((first.length - FADE) * EACH) / 1000}`;
    // Every pixel as it was. Otherwise the encoder leaves out what is nearly the same as before, and in a slow change that's
    // each step of it. So the board would shine through the page for the rest of the film.
    const webp = ["-c:v", "libwebp_anim", "-loop", "0", "-lossless", "1"];
    const how = ["-quality", "60", "-compression_level", "2"];
    ffmpeg([
      ...inputs,
      "-filter_complex",
      `[0][1]${over}`,
      ...webp,
      ...how,
      join(folder, "film.webp"),
    ]);
    const still = join(home, `0-${first.length - 1}.png`);
    ffmpeg(["-i", still, "-c:v", "libwebp", "-quality", "88", join(folder, "film-still.webp")]);
  } finally {
    rmSync(home, { recursive: true });
  }
}
