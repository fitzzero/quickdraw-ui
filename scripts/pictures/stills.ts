// The pictures on the pages in docs/. What a picture shows stands right below it on its page, so the two never say something
// different: this reads the code from there.
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Plugin } from "esbuild";
import type { Browser, BrowserContext, Page } from "playwright";
import type { Board } from "@fitzzero/quickdraw-ui/web/board";
import { ffmpeg } from "./ffmpeg";
import { openCode } from "./lab";

/** The first code below a picture, as a file that one can import: `below:docs/drawing.md#sizes`. */
const below: Plugin = {
  name: "the code below a picture",
  setup: ({ onResolve, onLoad }) => {
    onResolve({ filter: /^below:/ }, ({ path }) => ({ path: path.slice(6), namespace: "below" }));
    onLoad({ filter: /./, namespace: "below" }, ({ path }) => {
      const [file = "", name = ""] = path.split("#");
      const page = readFileSync(file, "utf8");
      const [, code] = /```ts\n([\s\S]*?)```/.exec(page.slice(page.indexOf(`${name}.webp`))) ?? [];
      if (code === undefined || !page.includes(`${name}.webp`)) {
        throw new Error(`There is no code below ${name}.webp in ${file}.`);
      }
      return { contents: code, loader: "ts", resolveDir: "demo/dinner" };
    });
  },
};

/** Pages side by side, each in a shadow root of its own. They stand on nothing, so they look right on any ground. */
const HTML = `<!doctype html><html lang="en"><meta charset="utf-8" /><style>
  html { background: transparent }
  body { display: inline-flex; gap: 20px; margin: 0; padding: 12px }
  body > div { border-radius: 10px; overflow: hidden; box-shadow: 0 0 0 1px #8888, 0 2px 10px #0003 }
</style><body><script type="module" src="main.js"></script></body></html>`;
const SHOW = `
import type { Filled } from "@fitzzero/quickdraw-ui/draw";
import type { Skin } from "@fitzzero/quickdraw-ui/skin";
import { play } from "@fitzzero/quickdraw-ui/web";
const show = (page: Filled, skin: Skin, wide: number, high: number): HTMLElement => {
  const [home, root] = [document.createElement("div"), document.createElement("div")];
  home.style.cssText = \`width:\${wide}px;height:\${high}px\`;
  root.style.height = "100%";
  document.body.append(home);
  home.attachShadow({ mode: "open" }).append(root);
  play(root, page, { skin });
  return root;
};
`;
/** A drawing of a page in docs/, in the bones, once for each of these moments. */
const drawn = (name: string, moments: readonly object[]): string => `${SHOW}
import { sample } from "#twin/sample";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import Drawing from "below:docs/drawing.md#${name}";
const [{ name, wide, high }] = Drawing.boxes;
for (const moment of ${JSON.stringify(moments)}) {
  show({ drawing: Drawing, screen: name, values: sample(Drawing, name, moment) }, bones, wide, high);
}`;
/** Three boats in the table, sorted by their names. */
const TABLES = `${SHOW}
import { each, fill } from "@fitzzero/quickdraw-ui/draw";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import Drawing from "below:docs/drawing.md#tables";
const boats = [
  ["Little Heron", "Aarhus", "9.1 m", "due"],
  ["Nordlys", "Tromsø", "12.4 m", "paid"],
  ["Old Thistle", "Gdańsk", "18.7 m", "paid"],
].map(([name, home, length, is], id) => ({ id, name, home, length, is }));
const nothing = (): void => undefined;
const page = fill(Drawing, "Harbour", {
  "By name": { onPress: nothing, sorted: "up" },
  "By home": nothing,
  Boat: each(boats, ({ name, home, length, is }) => ({
    ...{ is, Name: name, Home: home, Length: length, Ask: nothing },
  })),
});
const [{ wide, high }] = Drawing.boxes;
show(page, bones, wide, high);`;
/** Nothing is chosen yet, and then a size that nobody has any more. */
const CHOICES = `${SHOW}
import { fill } from "@fitzzero/quickdraw-ui/draw";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import Drawing from "below:docs/drawing.md#choices";
const nothing = (): void => undefined;
const [{ wide, high }] = Drawing.boxes;
for (const now of [{ value: null }, { value: "Medium", wrong: true }]) {
  const Size = { options: ["Small", "Medium", "Large"], onChoose: nothing, ...now };
  show(fill(Drawing, "Order", { Size, Send: nothing }), bones, wide, high);
}`;
/** Nobody has set the lamp in the hall yet, and then it's too loud. */
const SLIDERS = `${SHOW}
import { each, fill } from "@fitzzero/quickdraw-ui/draw";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import Drawing from "below:docs/drawing.md#sliders";
const nothing = (): void => undefined;
const [{ wide, high }] = Drawing.boxes;
const lamps = [{ id: "Kitchen", bright: 85 }, { id: "Hall", bright: null }];
for (const loud of [35, 80]) {
  const page = fill(Drawing, "Evening", {
    Loud: { value: loud, onChoose: nothing, wrong: loud > 50 },
    Lamp: each(lamps, ({ id, bright }) => ({ Name: id, Bright: { value: bright, onChoose: nothing } })),
    Save: nothing,
  });
  show(page, bones, wide, high);
}`;
/** Nothing is chosen yet, and then somebody comes back before they leave. */
const DAYS = `${SHOW}
import { fill } from "@fitzzero/quickdraw-ui/draw";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import Drawing from "below:docs/drawing.md#days";
const nothing = (): void => undefined;
const [{ wide, high }] = Drawing.boxes;
for (const [From, To, Quiet, Ink] of [["", "", "", ""], ["2027-03-12", "2027-03-02", "18:30", "#2155c4"]]) {
  const typed = (value: string) => ({ value, onType: nothing });
  const wrong = To !== "" && To < From;
  const page = fill(Drawing, "Away", {
    ...{ From: typed(From), To: { ...typed(To), wrong }, Quiet: typed(Quiet), Ink: typed(Ink), Save: nothing },
  });
  show(page, bones, wide, high);
}`;
/** Nobody has given anything yet, and then two papers, and a photo that is too large. */
const FILES = `${SHOW}
import { each, fill } from "@fitzzero/quickdraw-ui/draw";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import Drawing from "below:docs/drawing.md#files";
const nothing = (): void => undefined;
const [{ wide, high }] = Drawing.boxes;
for (const papers of [[], ["Insurance.pdf", "Plan of the deck.png"]]) {
  const page = fill(Drawing, "Boat", {
    Photo: { onFiles: nothing, wrong: papers.length > 0 },
    Papers: { onFiles: nothing, several: true },
    Paper: each(papers, (name) => ({ Name: name, Drop: nothing })),
    Save: nothing,
  });
  show(page, bones, wide, high);
}`;
/** Every core input kind, first ready to fill and then with mistakes shown below the fields that failed. */
const FORMS = `${SHOW}
import { fill } from "@fitzzero/quickdraw-ui/draw";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import Drawing from "below:docs/forms.md#forms";
const nothing = (): void => undefined;
const [{ wide, high }] = Drawing.boxes;
for (const isWrong of [false, true]) {
  const page = fill(Drawing, "Berth", {
    Email: { value: isWrong ? "ada@" : "", onType: nothing, wrong: isWrong },
    Size: {
      value: isWrong ? "Medium" : null,
      options: ["Small", "Medium", "Large"],
      onChoose: nothing,
      wrong: isWrong,
    },
    Day: { value: isWrong ? "2027-03-12" : "", onType: nothing },
    Papers: { onFiles: nothing, several: true },
    Storms: { on: isWrong, onToggle: nothing },
    Rules: { on: false, onToggle: nothing, wrong: isWrong },
    Loud: { value: isWrong ? 80 : 35, onChoose: nothing, wrong: isWrong },
    Save: nothing,
  });
  show(page, bones, wide, high);
}`;
/** The small app, with three dishes in it. */
const DINNER = `${SHOW}
import { each, fill } from "@fitzzero/quickdraw-ui/draw";
import Drawing from "./drawing";
const dishes = [["Pancakes", 3], ["Soup", 2], ["Dumplings", 1]].map(([name, votes], id) => ({ id, name, votes }));
const page = fill(Drawing, "Dinner", {
  Dish: each(dishes, ({ name, votes }) => ({ Name: \`\${name}\`, Votes: \`\${votes}\`, "Me too": () => undefined })),
  Idea: { value: "", onType: () => undefined },
});`;
const LOOKS = `${DINNER}
import evening from "below:docs/looks.md#looks";
import { looks } from "../../scripts/pictures/looks";
[...looks, evening].forEach((look) => show(page, look, 300, 330));`;
/** At rest, below the mouse, and pressed. Each page has a mouse of its own, which one sees as well. */
const THINGS = `${DINNER}
import keys from "below:docs/looks.md#things";
const pages = [[], ["pointerover"], ["pointerover", "pointerdown"]].map((does) => ({
  does,
  root: show(page, keys, 300, 354),
}));
const go = (): void => {
  for (const { root, does } of pages) {
    const button = root.querySelector("button") as HTMLElement;
    const { left, top, width, height } = button.getBoundingClientRect();
    const [x, y] = [left + width * 0.85, top + height * 0.65];
    for (const name of does) {
      const at = { clientX: x, clientY: y, pointerType: "mouse", isPrimary: true };
      button.dispatchEvent(new PointerEvent(name, { ...at, bubbles: true, composed: true }));
    }
    if (does.length > 0) {
      const mouse = document.createElement("div");
      mouse.style.cssText = \`all:unset;position:fixed;left:\${x}px;top:\${y}px;pointer-events:none\`;
      mouse.innerHTML = '<svg width="22" height="30"><path d="M1 1v22l5.5-5 4 9 4-2-4-8.5h8z" fill="#000" stroke="#fff" stroke-width="1.5"/></svg>';
      document.body.append(mouse);
    }
  }
};
Object.assign(window, { go });`;

interface Still {
  readonly name: string;
  readonly code: string;
}
export const STILLS: readonly Still[] = [
  { name: "letters", code: drawn("letters", [{}]) },
  { name: "sizes", code: drawn("sizes", [{}]) },
  { name: "states", code: drawn("states", [{ "List/is": ["filled"] }, { "List/is": ["empty"] }]) },
  { name: "fields", code: drawn("fields", [{}, { "Email/wrong": ["wrong"] }]) },
  { name: "forms", code: FORMS },
  { name: "choices", code: CHOICES },
  { name: "sliders", code: SLIDERS },
  { name: "days", code: DAYS },
  { name: "files", code: FILES },
  { name: "on-top", code: drawn("on-top", [{ Menu: true }, { Sure: true }]) },
  { name: "tables", code: TABLES },
  { name: "looks", code: LOOKS },
  { name: "things", code: THINGS },
];

export async function still(
  browser: Browser,
  { name, code }: Still,
  folder: string,
): Promise<void> {
  const context = await browser.newContext({
    ...{ viewport: { width: 1400, height: 1000 }, deviceScaleFactor: 2, colorScheme: "light" },
    // The text beside them says how a day is written there.
    locale: "en-GB",
  });
  const page = await openCode(context, {
    ...{ html: HTML, code, folder: "demo/dinner", plugins: [below] },
  });
  // The engine draws all of them by then, and has the letters for it.
  await page.waitForFunction(() =>
    [...document.querySelectorAll("body > div")].every(
      (home) => home.shadowRoot?.querySelector("canvas")?.hidden === false,
    ),
  );
  // Whatever happens on them after that has come to rest.
  await page.evaluate(() => (window as Window & { go?: () => void }).go?.());
  await page.waitForTimeout(500);
  save(await page.locator("body").screenshot({ omitBackground: true }), name, folder);
  await context.close();
}
/** What is dark all over needs more than 90, or one sees each piece of 16 pixels in it. */
export function save(picture: Buffer, name: string, folder: string, quality = 90): void {
  const file = join(tmpdir(), `${name}-${process.pid}.png`);
  writeFileSync(file, picture);
  const how = ["-c:v", "libwebp", "-quality", `${quality}`];
  ffmpeg(["-i", file, ...how, join(folder, `${name}.webp`)]);
  rmSync(file);
}

/** The board of the lab with a drawing on it. One box is selected, so its editor is open. */
export async function boardStill(browser: Browser, folder: string): Promise<void> {
  const context = await browser.newContext({
    ...{ viewport: { width: 1280, height: 760 }, deviceScaleFactor: 1.5, colorScheme: "light" },
    reducedMotion: "reduce",
  });
  const page = await openCode(context, {
    html: readFileSync("demo/board/index.html", "utf8"),
    code: `history.replaceState(null, "", "?demo");\n${readFileSync("demo/board/main.ts", "utf8")}`,
    folder: "demo/board",
  });
  await page.waitForTimeout(600);
  // One page of it, and in there a list with three states.
  const [x, y] = await page.evaluate(async () => {
    const { board } = window as unknown as { board: Board };
    board.look("Chats page");
    await new Promise((then) => {
      setTimeout(then, 600);
    });
    const list = board.where("Chats page.Main.List");
    return list ? ([list.x + list.wide / 2, list.y + list.high * 0.8] as const) : [0, 0];
  });
  await page.mouse.click(x, y);
  // Where nothing lights up below it.
  await page.mouse.move(1230, 300);
  await page.waitForTimeout(800);
  save(await page.screenshot(), "board", folder);
  await context.close();
}

const GARDEN = `Garden: screen, 1280 x 800, row
  Side: same as Side
  Main: rest
Side: 280 x 600
  Head: row
    Logo: picture, 32 x 32
    Name: title "The garden", rest
  Menu: rest
    Today: link "Today"
    Beds: only in filled
      Herbs: link "Herbs"
      Roses: link "Roses"
      Plums: link "Plums"
    Gray: 96 high, only in loading
    Failed: only in failed
      Why: text "Your beds didn't load."
      Again: button "Try again"
    Shed: link "The shed"
  You: row
    Me: button "Ada Moss", rest, only in signed in
    Sign in: link "Sign in", rest, only in signed out
`;
/** A board that somebody has drawn already, with its pages at these places. It looks at one of them, and says where that is. */
async function openKept(
  context: BrowserContext,
  text: string,
  places: Readonly<Record<string, readonly [number, number]>>,
  at: string,
): Promise<{ readonly page: Page; readonly x: number; readonly y: number }> {
  const kept = JSON.stringify({ n: 0, text, beside: { places, notes: [] } });
  const page = await openCode(context, {
    html: readFileSync("demo/board/index.html", "utf8"),
    code: `localStorage.setItem("quickdraw-board", ${JSON.stringify(kept)});\n${readFileSync("demo/board/main.ts", "utf8")}`,
    folder: "demo/board",
  });
  await page.waitForTimeout(600);
  const where = await page.evaluate(async (name) => {
    const { board } = window as unknown as { board: Board };
    board.look(name);
    await new Promise((then) => {
      setTimeout(then, 800);
    });
    return board.where(name);
  }, at);
  return { page, x: where?.x ?? 0, y: where?.y ?? 0 };
}
/** What stands around a board is no part of such a picture. */
const ALONE = ".bar, .tip, .corner, .die { visibility: hidden !important }";

/** A part that shows one of its looks, and all of them beside it. */
export async function partStill(browser: Browser, folder: string): Promise<void> {
  const context = await browser.newContext({
    ...{ viewport: { width: 1000, height: 780 }, deviceScaleFactor: 1.5, colorScheme: "light" },
    reducedMotion: "reduce",
  });
  const places = { Garden: [0, 0], Side: [0, 1000] } as const;
  const { page, x, y } = await openKept(context, GARDEN, places, "Side");
  // The last one in the second line.
  await page.mouse.click(x + 280 + 34 + 130 + 18 + 60, y + 600 / 2 + 80);
  await page.keyboard.press("Escape");
  await page.mouse.move(980, 400);
  await page.waitForTimeout(600);
  const clip = { x: x - 30, y: y - 44, width: 280 + 34 + 130 * 2 + 18 + 60, height: 600 + 74 };
  save(await page.screenshot({ clip, style: ALONE }), "looks-of-a-part", folder);
  await context.close();
}

const PLANTS = `Plants: screen, 640 x 400, row
  Sidebar: same as Sidebar
  Main: rest
    Head: row
      Title: title "Your plants", rest
      Add: button "Add one"
    Plant: row, many
      Face: picture, 28 x 28
      Name: text "Tomato", rest
      Water: button "Water"
Welcome: screen, 640 x 400, row
  Sidebar: same as Sidebar, as signed out
  Main: rest
    Title: title "Grow something"
    Why: text "Sign in, and your plants are here on every device."
Sidebar: 200 wide
  Menu: rest
    Home: link "Home"
    Plants: link "Plants"
    Seeds: link "Seeds"
    Shed: link "Shed"
  You
    Me: button "Ada", only in signed in
    Sign in: button "Sign in", only in signed out
`;
/** Two pages with the same part. One of them always shows it in the same state. */
export async function twoStill(browser: Browser, folder: string): Promise<void> {
  const context = await browser.newContext({
    // It looks at the first page, and the second one still has room beside it.
    ...{ viewport: { width: 1700, height: 500 }, deviceScaleFactor: 1.5, colorScheme: "light" },
    reducedMotion: "reduce",
  });
  const places = { Plants: [0, 0], Welcome: [676, 0], Sidebar: [0, 1000] } as const;
  const { page, x, y } = await openKept(context, PLANTS, places, "Plants");
  const second = await page.evaluate(() =>
    (window as unknown as { board: Board }).board.where("Welcome"),
  );
  const { x: right = 0, wide = 0, high = 0 } = second ?? {};
  const clip = { x: x - 12, y: y - 32, width: right + wide - x + 24, height: high + 44 };
  save(await page.screenshot({ clip, style: ALONE }), "in-two-states", folder);
  await context.close();
}

/** One step of the walk that the lab has: a message gets to the server. */
export async function walkStill(browser: Browser, folder: string): Promise<void> {
  const context = await browser.newContext({
    ...{ viewport: { width: 1120, height: 600 }, deviceScaleFactor: 1.5, colorScheme: "light" },
    reducedMotion: "reduce",
  });
  const page = await openCode(context, {
    html: readFileSync("demo/board/index.html", "utf8"),
    code: `history.replaceState(null, "", "?walk&step=4");\n${readFileSync("demo/board/main.ts", "utf8")}`,
    folder: "demo/board",
  });
  await page.getByText("4 of 9", { exact: true }).waitFor();
  await page.waitForTimeout(600);
  save(await page.screenshot(), "walk", folder);
  await context.close();
}

/** The page of the garden in the look called Night. One chat has come toward the mouse. */
export async function nightStill(browser: Browser, folder: string): Promise<void> {
  const context = await browser.newContext({
    ...{ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5, colorScheme: "dark" },
  });
  const page = await openCode(context, {
    html: readFileSync("demo/garden/index.html", "utf8"),
    code: `history.replaceState(null, "", "?look=night");\n${readFileSync("demo/garden/main.ts", "utf8")}`,
    folder: "demo/garden",
  });
  await page.locator("canvas").first().waitFor();
  const {
    x = 0,
    y = 0,
    width = 0,
  } = (await page.getByRole("button", { name: /^Harbour picnic 3 members/ }).boundingBox()) ?? {};
  await page.mouse.move(x + width * 0.8, y + 50);
  await page.waitForTimeout(800);
  save(await page.screenshot(), "night", folder, 97);
  await context.close();
}

/** The lab with all looks of a page for a phone. */
export async function labStill(browser: Browser, folder: string): Promise<void> {
  const context = await browser.newContext({
    ...{ viewport: { width: 1480, height: 720 }, deviceScaleFactor: 1.25, colorScheme: "light" },
  });
  const page = await openCode(context, {
    html: readFileSync("demo/index.html", "utf8"),
    code: `location.hash = "#chats/Chats?on=phone&skin=Without+names";\n${readFileSync("demo/main.ts", "utf8")}`,
    folder: "demo",
  });
  await page.getByRole("figure", { name: "Ask" }).getByRole("dialog").waitFor();
  await page.waitForTimeout(300);
  save(await page.screenshot(), "lab", folder);
  await context.close();
}
