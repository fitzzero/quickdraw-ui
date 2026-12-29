// Moving an open window to a sharper screen, and printing a page or a board onto paper.
import { inflateSync } from "node:zlib";
import { expect, type Page, test } from "playwright/test";
import { Board } from "./board";
import { openPage } from "./pages";
import { expectSame } from "./pictures";
import { runApp } from "./run-app";
import { expectEnd, openTalk, rewrite, SAYS } from "./talk";
import { quiet } from "./waits";

const PHONE = { width: 390, height: 844 };
const DESK = { width: 900, height: 620 };

/** Two pictures later, everything has arrived. */
const settled = (page: Page): Promise<void> =>
  page.evaluate(
    () =>
      new Promise<void>((then) => {
        requestAnimationFrame(() => requestAnimationFrame(() => then()));
      }),
  );

function unpackStream(body: string): string {
  const stream = body.match(/stream\r?\n([\s\S]*?)\r?\nendstream/)?.[1];
  if (stream === undefined) {
    return body;
  }
  try {
    return `${body}\n${inflateSync(Buffer.from(stream, "latin1")).toString("latin1")}`;
  } catch {
    return `${body}\n${stream}`;
  }
}

/** How many sheets a PDF has, and the words that stand on them. */
function readPdf(pdf: Buffer): {
  readonly sheets: number;
  readonly text: string;
  readonly bytes: number;
} {
  const raw = pdf.toString("latin1");
  const sheets = (raw.match(/\/Type\s*\/Page\b(?!s)/g) ?? []).length;
  const objects = new Map(
    [...raw.matchAll(/(\d+)\s+0\s+obj\b([\s\S]*?)endobj/g)].map(([, id = "", body = ""]) => [
      id,
      unpackStream(body),
    ]),
  );
  const cmaps = new Map(
    [...objects]
      .filter(([, text]) => text.includes("begincmap"))
      .map(([id, text]) => [id, readCmap(text)]),
  );
  const fonts = new Map<string, ReadonlyMap<number, string>>();
  for (const [, name = "", fontId = ""] of raw.matchAll(/\/(F\d+)\s+(\d+)\s+0\s+R/g)) {
    const unicodeId = objects.get(fontId)?.match(/\/ToUnicode\s+(\d+)\s+0\s+R/)?.[1] ?? "";
    const cmap = cmaps.get(unicodeId);
    if (cmap) {
      fonts.set(name, cmap);
    }
  }
  const text = [...objects.values()]
    .filter((body) => body.includes("\nBT\n") || body.startsWith("BT\n"))
    .map((body) => decodeText(body, fonts))
    .join("\n");
  return { sheets, text, bytes: pdf.byteLength };
}

function readCmap(cmap: string): ReadonlyMap<number, string> {
  const chars = new Map<number, string>();
  const hex = (part: string): number => Number.parseInt(part, 16);
  const fromHex = (value: string): string =>
    String.fromCharCode(...(value.match(/.{1,4}/g) ?? []).map(hex));
  for (const [, block = ""] of cmap.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) {
    for (const [, glyph = "", unicode = ""] of block.matchAll(
      /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g,
    )) {
      chars.set(hex(glyph), fromHex(unicode));
    }
  }
  addRanges(cmap, chars, hex);
  return chars;
}

function addRanges(cmap: string, chars: Map<number, string>, hex: (part: string) => number): void {
  for (const [, block = ""] of cmap.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
    const lines = block.matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g);
    for (const [, from = "0", to = "-1", start = "0"] of lines) {
      const [first, last, base] = [hex(from), hex(to), hex(start)];
      for (let code = first; code <= last; code++) {
        chars.set(code, String.fromCharCode(base + code - first));
      }
    }
  }
}

function decodeText(
  stream: string,
  fonts: ReadonlyMap<string, ReadonlyMap<number, string>>,
): string {
  let current: ReadonlyMap<number, string> | undefined;
  const parts: string[] = [];
  const tokens = stream.matchAll(/\/(F\d+)\s+[\d.]+\s+Tf|<([0-9A-Fa-f]+)>|\bET\b/g);
  for (const [token, font, hex] of tokens) {
    if (font) {
      current = fonts.get(font);
    } else if (hex && current) {
      for (const glyph of hex.match(/.{1,4}/g) ?? []) {
        parts.push(current.get(Number.parseInt(glyph, 16)) ?? "");
      }
    } else if (token === "ET") {
      parts.push(" ");
    }
  }
  return parts.join("");
}

test("a page pulled to a sharper screen and back is as sharp as one opened there", async ({
  page,
  browser,
  browserName,
}, info) => {
  test.skip(browserName !== "chromium", "Only Chrome changes screen density for a test");
  await page.setViewportSize(PHONE);
  await openPage(page, "chats/Chats");
  const sizeOf = (): Promise<readonly [number, number]> =>
    page
      .locator("#page canvas")
      .evaluate((canvas: HTMLCanvasElement) => [canvas.width, canvas.height] as const);
  expect(await sizeOf()).toEqual([PHONE.width, PHONE.height]);
  const first = await page.screenshot({ caret: "hide" });

  const session = await page.context().newCDPSession(page);
  await session.send("Emulation.setDeviceMetricsOverride", {
    ...PHONE,
    deviceScaleFactor: 2,
    mobile: false,
  });
  await settled(page);
  expect(await sizeOf()).toEqual([PHONE.width * 2, PHONE.height * 2]);
  const moved = Buffer.from((await session.send("Page.captureScreenshot")).data, "base64");

  const sharp = await browser.newContext({ viewport: PHONE, deviceScaleFactor: 2 });
  const fresh = await sharp.newPage();
  await openPage(fresh, "chats/Chats");
  const openedThere = await fresh.screenshot({ caret: "hide" });
  await sharp.close();
  await expectSame(page, info, { html: openedThere, engine: moved }, { reach: 2 });

  await session.send("Emulation.setDeviceMetricsOverride", {
    ...PHONE,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await settled(page);
  expect(await sizeOf()).toEqual([PHONE.width, PHONE.height]);
  await expectSame(page, info, { html: first, engine: await page.screenshot({ caret: "hide" }) });
});

test("a board pulled to a sharper screen and back is as sharp as one opened there", async ({
  page,
  browser,
  browserName,
}, info) => {
  test.skip(browserName !== "chromium", "Only Chrome changes screen density for a test");
  await page.setViewportSize(DESK);
  await page.goto("/board/index.html?demo");
  await quiet(page);
  const sizeOf = (): Promise<readonly [number, number]> =>
    page
      .locator("#board canvas")
      .first()
      .evaluate((canvas: HTMLCanvasElement) => [canvas.width, canvas.height] as const);
  expect(await sizeOf()).toEqual([DESK.width, DESK.height]);
  const first = await page.screenshot();

  const session = await page.context().newCDPSession(page);
  await session.send("Emulation.setDeviceMetricsOverride", {
    ...DESK,
    deviceScaleFactor: 2,
    mobile: false,
  });
  await quiet(page);
  expect(await sizeOf()).toEqual([DESK.width * 2, DESK.height * 2]);
  const moved = Buffer.from((await session.send("Page.captureScreenshot")).data, "base64");

  const sharp = await browser.newContext({ viewport: DESK, deviceScaleFactor: 2 });
  const fresh = await sharp.newPage();
  await fresh.goto("/board/index.html?demo");
  await quiet(fresh);
  const openedThere = await fresh.screenshot();
  await sharp.close();
  await expectSame(page, info, { html: openedThere, engine: moved }, { reach: 2 });

  await session.send("Emulation.setDeviceMetricsOverride", {
    ...DESK,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await quiet(page);
  expect(await sizeOf()).toEqual([DESK.width, DESK.height]);
  await expectSame(page, info, { html: first, engine: await page.screenshot() });
});

test("a board hears when matchMedia says the screen has more pixels", async ({ page }) => {
  await page.setViewportSize(DESK);
  await page.addInitScript(() => {
    const ask = window.matchMedia.bind(window);
    let density = 1;
    let last: MediaQueryList | undefined;
    Object.defineProperty(window, "devicePixelRatio", { get: () => density });
    window.matchMedia = (query) => {
      const list = ask(query);
      last = query.includes("resolution") ? list : last;
      return list;
    };
    window.addEventListener("density", (event) => {
      density = (event as CustomEvent<number>).detail;
      last?.dispatchEvent(new Event("change"));
    });
  });
  await page.goto("/board/index.html?demo");
  await settled(page);
  const width = (): Promise<number> =>
    page
      .locator("#board canvas")
      .first()
      .evaluate((canvas: HTMLCanvasElement) => canvas.width);
  for (const density of [2, 3, 1]) {
    await page.evaluate((now) => {
      dispatchEvent(new CustomEvent("density", { detail: now }));
    }, density);
    await settled(page);
    expect(await width()).toBe(DESK.width * density);
  }
});

test("printing a long page puts every row across sheets with searchable words, and leaves the screen as it was", async ({
  page,
  browserName,
}, info) => {
  await page.setViewportSize(PHONE);
  await page.goto("/chats/index.html?count=300&every=0");
  await expect(page.locator("canvas")).toBeVisible();
  await page.locator(".v").evaluate((view: HTMLElement) => {
    view.scrollTop = 4000;
  });
  await settled(page);
  const rows = page.getByRole("listitem");
  const mountedBefore = await rows.count();
  expect(mountedBefore).toBeLessThanOrEqual(200);
  const shot = (): Promise<Buffer> =>
    page.screenshot({ caret: "hide", style: ".v { scrollbar-width: none !important }" });
  const screenBefore = await shot();

  // Every browser opens scrolling boxes and brings up to 2,000 rows while printing.
  await page.evaluate(() => dispatchEvent(new Event("beforeprint")));
  await page.emulateMedia({ media: "print" });
  expect(await rows.count()).toBe(300);
  await expect(page.locator("canvas")).toBeHidden();
  expect(
    await page.locator(".v").evaluate((view) => view.getBoundingClientRect().height),
  ).toBeGreaterThan(10_000);
  await page.emulateMedia({ media: null });
  await page.evaluate(() => dispatchEvent(new Event("afterprint")));
  await settled(page);

  expect(await rows.count()).toBeLessThanOrEqual(200);
  expect(await page.locator(".v").evaluate((view) => view.scrollTop)).toBe(4000);
  await expect(page.locator("canvas")).toBeVisible();
  await expectSame(page, info, { html: screenBefore, engine: await shot() });

  if (browserName === "chromium") {
    const { sheets, text } = readPdf(await page.pdf());
    await settled(page);
    expect(sheets).toBeGreaterThan(15);
    expect(text).toContain("Ada");
    expect(text).toContain("150");
    expect(text).toContain("299");
    expect(await rows.count()).toBeLessThanOrEqual(200);
    expect(await page.locator(".v").evaluate((view) => view.scrollTop)).toBe(4000);
    await expectSame(page, info, { html: screenBefore, engine: await shot() });
  }

  // Even a list of thousands brings at most 2,000 rows for paper.
  await page.goto("/chats/index.html?count=2500&every=0");
  await expect(page.locator("canvas")).toBeVisible();
  await page.evaluate(() => dispatchEvent(new Event("beforeprint")));
  expect(await rows.count()).toBe(2000);
  await page.evaluate(() => dispatchEvent(new Event("afterprint")));
  expect(await rows.count()).toBeLessThanOrEqual(200);
});

test("a field for many lines shows all of them on paper, and is never lower than on the screen", async ({
  page,
}) => {
  await page.setViewportSize(DESK);
  await runApp(page, "lines-app.ts", [DESK.width, DESK.height], false);
  const highOf = async (name: string): Promise<number> => {
    const field = page.getByRole("textbox", { name: new RegExp(`^${name}`) });
    return Math.round((await field.boundingBox())?.height ?? 0);
  };
  const about = page.getByRole("textbox", { name: /^A few words/ });
  const words = Array.from({ length: 12 }, (_, k) => `Line ${k + 1}`).join("\n");
  await about.fill(words);
  await page.getByRole("textbox", { name: /^Write a message/ }).fill(words);
  await about.evaluate((field) => field.scrollTo(0, 60));
  await settled(page);
  const names = ["A few words", "Write a plan", "Write a message", "Your name"];
  const onScreen = [154, 100, 132, 44];
  expect(await Promise.all(names.map(highOf))).toEqual(onScreen);
  await page.evaluate(() => dispatchEvent(new Event("beforeprint")));
  await page.emulateMedia({ media: "print" });
  // Nothing stands in the second one, and nobody can write more than one line into the last one.
  expect(await Promise.all(names.map(highOf))).toEqual([22 * 13, 100, 22 * 13, 44]);
  await page.emulateMedia({ media: null });
  await page.evaluate(() => dispatchEvent(new Event("afterprint")));
  await settled(page);
  expect(await Promise.all(names.map(highOf))).toEqual(onScreen);
  expect(await about.evaluate((field) => field.scrollTop)).toBe(60);
});

test("printing a board puts the whole board on one light sheet without the bar, and leaves the screen as it was", async ({
  page,
  browserName,
}, info) => {
  await page.setViewportSize(DESK);
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/board/index.html?demo");
  await quiet(page);
  const screenBefore = await page.screenshot();

  await page.evaluate(() => dispatchEvent(new Event("beforeprint")));
  await page.emulateMedia({ media: "print" });
  const paper = page.locator("#board .paper");
  await expect(paper).toBeVisible();
  await expect(page.locator("#board .tools")).toBeHidden();
  const stats = await paper.evaluate((canvas: HTMLCanvasElement) => {
    const context = canvas.getContext("2d");
    const data =
      context?.getImageData(0, 0, canvas.width, canvas.height).data ?? new Uint8ClampedArray();
    let [light, dark, marginNonWhite] = [0, 0, 0];
    for (let k = 0; k < data.length; k += 64) {
      const sum = (data[k] ?? 0) + (data[k + 1] ?? 0) + (data[k + 2] ?? 0);
      light += sum > 660 ? 1 : 0;
      dark += sum < 360 ? 1 : 0;
    }
    // The outer margin is pure white ground with zero grid dots.
    const marginRows = 36;
    for (let y = 2; y < marginRows; y++) {
      for (let x = 2; x < canvas.width - 2; x += 4) {
        const i = (y * canvas.width + x) * 4;
        if (data[i] !== 255 || data[i + 1] !== 255 || data[i + 2] !== 255 || data[i + 3] !== 255) {
          marginNonWhite += 1;
        }
      }
    }
    return { width: canvas.width, height: canvas.height, light, dark, marginNonWhite };
  });
  expect(stats.width).toBeGreaterThanOrEqual(2400);
  expect(stats.light).toBeGreaterThan(stats.dark * 5);
  expect(stats.dark).toBeGreaterThan(50);
  expect(stats.marginNonWhite).toBe(0);

  await page.emulateMedia({ media: null });
  await page.evaluate(() => dispatchEvent(new Event("afterprint")));
  await quiet(page);
  await expect(paper).toHaveCount(0);
  await expect(page.locator("#board .tools")).toBeVisible();
  await expectSame(page, info, { html: screenBefore, engine: await page.screenshot() });

  if (browserName === "chromium") {
    const { sheets, bytes } = readPdf(await page.pdf());
    await quiet(page);
    expect(sheets).toBe(1);
    expect(bytes).toBeGreaterThan(20_000);
    await expectSame(page, info, { html: screenBefore, engine: await page.screenshot() });

    // A very wide board shrinks onto one sheet instead of getting cut.
    const wideText = Array.from({ length: 24 }, (_, k) => `P${k}: screen, 390 x 844`).join("\n\n");
    const places = Object.fromEntries(
      Array.from({ length: 24 }, (_, k) => [`P${k}`, [k * 1400, 0] as const]),
    );
    await Board.with(page, wideText, places);
    const widePdf = readPdf(await page.pdf());
    expect(widePdf.sheets).toBe(1);
    expect(widePdf.bytes).toBeGreaterThan(15_000);
  }
});

test("printing a board with many pages keeps every arrow on a pure white dot-free sheet", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const names = ["A", "B", "C", "D", "E", "F"];
  const text = `${names.map((n) => `${n}: screen, 390 x 844`).join("\n\n")}\n\nA -> B\nC -> D\nE -> F\n`;
  const places = Object.fromEntries(names.map((n, k) => [n, [k * 640, 0] as const]));
  const board = await Board.with(page, text, places);
  await board.button("Menu").click();
  await page
    .getByRole("group", { name: "Ink" })
    .getByRole("button", { name: "violet", exact: true })
    .click();
  await board.press(await board.spot("C"));
  await page.evaluate(() => dispatchEvent(new Event("beforeprint")));
  const printed = await page.locator("#board .paper").evaluate((canvas: HTMLCanvasElement) => {
    const ctx = canvas.getContext("2d");
    const { width, height } = canvas;
    const data = ctx?.getImageData(0, 0, width, height).data ?? new Uint8ClampedArray();
    let groundNonWhite = 0;
    for (let y = height - 92; y < height - 64; y++) {
      for (let x = 80; x < width - 80; x += 2) {
        const i = (y * width + x) * 4;
        if (data[i] !== 255 || data[i + 1] !== 255 || data[i + 2] !== 255 || data[i + 3] !== 255) {
          groundNonWhite += 1;
        }
      }
    }
    const gapArrows = [0.135, 0.5, 0.865].map((share) => {
      const cx = Math.round(width * share);
      let ink = 0;
      for (let y = Math.round(height * 0.25); y < Math.round(height * 0.8); y++) {
        for (let dx = -6; dx <= 6; dx++) {
          const i = (y * width + cx + dx) * 4;
          if ((data[i] ?? 255) < 245 || (data[i + 1] ?? 255) < 245 || (data[i + 2] ?? 255) < 245) {
            ink += 1;
          }
        }
      }
      return ink > 0;
    });
    return { groundNonWhite, gapArrows };
  });
  expect(printed.groundNonWhite).toBe(0);
  expect(printed.gapArrows).toEqual([true, true, true]);
  await page.evaluate(() => dispatchEvent(new Event("afterprint")));
});

test("a chat that opens at its end is on paper from its first message on", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "Only Chrome writes a PDF for a test");
  await page.setViewportSize(PHONE);
  await openTalk(page);
  await rewrite(page, SAYS);
  const { sheets, text } = readPdf(await page.pdf({ width: "390px", height: "844px" }));
  expect(sheets).toBeGreaterThan(4);
  const found = [...text.matchAll(/(\d+)\. One/g)].map(([, id]) => Number(id));
  expect(found).toEqual(Array.from({ length: 60 }, (_, at) => at + 1));
  await expectEnd(page);
});
