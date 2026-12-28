// Overlays in windows of every size, above a phone's keyboard, and on a board: nothing leaves the
// window, every button can be reached, and the browser and the engine come to the same numbers.
import { expect, type Page, test } from "playwright/test";
import type { TriedLab } from "../demo/tried/main";
import { keyboardOf } from "./board";
import { expectSame } from "./pictures";
import { scrollThere } from "./talk";
import { Trying, WINDOWS } from "./trying";

test.use({ contextOptions: { reducedMotion: "reduce" } });

function rng(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** Builds a drawing with a dialog, drawer, note or standing menu that has 0, 1 or 2 scrollers. */
function randomDialog(seed: number, isDesk: boolean): string {
  const next = rng(seed);
  const pick = <T>(all: readonly T[]): T => all[Math.floor(next() * all.length)] as T;
  const screenSize = isDesk ? "1280 x 800" : "390 x 844";
  const wide = pick(["", ", 260 wide", ", 420 wide", ", 640 wide"]);
  const high = pick(["", "", ", 280 high", ", 540 high"]);
  const place = pick(["middle", "left", "right", "bottom", "top right", "below Open"]);
  const mode = seed % 3;
  const lines = (prefix: string, count: number): string =>
    Array.from(
      { length: count },
      (_, k) => `${prefix}Line ${k + 1}: text "Item ${k + 1} with words that wrap in narrow rooms"`,
    ).join("\n");
  const body =
    mode === 0
      ? `${lines("    ", 4 + Math.floor(next() * 14))}`
      : mode === 1
        ? `    First: scrolls\n${lines("      ", 6 + Math.floor(next() * 10))}`
        : `    First: scrolls\n${lines("      ", 5 + Math.floor(next() * 8))}\n    Second: scrolls\n${lines("      ", 6 + Math.floor(next() * 10))}`;
  return `Home: screen, ${screenSize}
  Open: button "Open"
  Overlay: over Home, ${place}${wide}${high}
    Heading: title "Choose an option"
${body}
    Actions: row, right
      Cancel: button "Cancel"
      Confirm: button "Confirm"

Open -> Overlay: opens
Cancel -> Overlay: closes
Confirm -> Overlay: closes
`;
}

async function playInApp(
  page: Page,
  text: string,
  screen: string,
  size: readonly [number, number],
): Promise<void> {
  if (!page.url().includes("/tried/")) {
    await page.goto("/tried/index.html?empty");
  }
  await page.evaluate(
    ([drawn, at, box]) => {
      (window as unknown as { tried: TriedLab }).tried.play(drawn, at, box);
    },
    [text, screen, size] as const,
  );
  await expect(page.locator(".qd > canvas")).toBeVisible();
}

async function expectPlainAndEngineSame(
  page: Page,
  info: Parameters<typeof expectSame>[1],
): Promise<void> {
  const waitFrames = (): Promise<void> =>
    page.evaluate(
      () =>
        new Promise<void>((then) => {
          requestAnimationFrame(() => {
            requestAnimationFrame(() => {
              then();
            });
          });
        }),
    );
  await waitFrames();
  const engine = await page.screenshot();
  await page.evaluate(() => {
    (window as unknown as { tried: TriedLab }).tried.setPlain(true);
  });
  await waitFrames();
  const html = await page.screenshot();
  await page.evaluate(() => {
    (window as unknown as { tried: TriedLab }).tried.setPlain(false);
  });
  await expectSame(page, info, { html, engine }, { close: 130 });
}

for (const [where, isDesk] of [
  ["desk", true],
  ["phone", false],
] as const) {
  test(`random dialogs in random windows stay inside the window, reach every button, and match the engine: ${where}`, async ({
    page,
  }, info) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(String(error.stack ?? error)));
    page.on("console", (msg) => {
      if (/apart\./.test(msg.text())) {
        errors.push(msg.text());
      }
    });

    const next = rng(isDesk ? 101 : 202);
    for (let k = 0; k < 12; k++) {
      const width = isDesk ? 680 + Math.floor(next() * 620) : 280 + Math.floor(next() * 160);
      const height = isDesk ? 320 + Math.floor(next() * 520) : 260 + Math.floor(next() * 580);
      await page.setViewportSize({ width, height });
      const text = randomDialog(k + (isDesk ? 1 : 50), isDesk);
      await playInApp(page, text, "Home", [width, height]);
      await page.getByRole("button", { name: "Open", exact: true }).click();

      const box = await page.evaluate(() => {
        const root = document.querySelector(".qd") as HTMLElement;
        const win = root.getBoundingClientRect();
        const over = [...root.querySelectorAll<HTMLElement>(".o > [class^=b]")].find((el) =>
          el.checkVisibility(),
        );
        const rect = over?.getBoundingClientRect();
        return rect
          ? {
              left: rect.left - win.left,
              top: rect.top - win.top,
              right: win.right - rect.right,
              bottom: win.bottom - rect.bottom,
            }
          : undefined;
      });
      expect(box, `seed ${k}`).toBeDefined();
      expect(box?.left ?? -1, `seed ${k} left`).toBeGreaterThanOrEqual(-0.5);
      expect(box?.top ?? -1, `seed ${k} top`).toBeGreaterThanOrEqual(-0.5);
      expect(box?.right ?? -1, `seed ${k} right`).toBeGreaterThanOrEqual(-0.5);
      expect(box?.bottom ?? -1, `seed ${k} bottom`).toBeGreaterThanOrEqual(-0.5);

      if (k < 3) {
        await expectPlainAndEngineSame(page, info);
      }

      const confirm = page.getByRole("button", { name: "Confirm", exact: true });
      await confirm.scrollIntoViewIfNeeded();
      await expect(confirm).toBeInViewport({ ratio: 0.95 });
      await confirm.click();
      expect(errors, `seed ${k}`).toEqual([]);
    }
  });
}

test("above a phone keyboard, a dialog ends where the keyboard begins and reaches its buttons", async ({
  page,
}) => {
  await page.setViewportSize(WINDOWS.phone);
  const cover = await keyboardOf(page);
  const text = `Home: screen, 390 x 844
  Open: button "Open"
  Ask: 340 wide, over Home, middle
    Heading: title "New message"
    Topic: field "Subject"
    Note 1: 180 high
    Note 2: 180 high
    Note 3: 180 high
    Send: button "Send"

Open -> Ask: opens
Send -> Ask: closes
`;
  const errors: string[] = [];
  page.on("console", (msg) => {
    if (/apart\./.test(msg.text())) {
      errors.push(msg.text());
    }
  });
  await playInApp(page, text, "Home", [390, 844]);
  await page.getByRole("button", { name: "Open", exact: true }).click();
  await cover(364);

  await expect
    .poll(async () => {
      const dialog = page.locator("dialog.o > [class^=b]");
      const box = await dialog.boundingBox();
      return box ? Math.round(box.y + box.height) : 999;
    })
    .toBeLessThanOrEqual(480);

  const send = page.getByRole("button", { name: "Send", exact: true });
  await send.scrollIntoViewIfNeeded();
  const sendBox = await send.boundingBox();
  expect((sendBox?.y ?? 999) + (sendBox?.height ?? 0)).toBeLessThanOrEqual(480.5);
  await send.click();
  await expect(page.getByRole("dialog")).toBeHidden();
  expect(errors).toEqual([]);
});

test("on a board a dialog is as large as what is in it, and trying the page caps and scrolls it", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 620 });
  const text = `Home: screen, 390 x 700
  Open: button "Open"
  Sure: 320 wide, over Home, middle
    Heading: title "Long terms"
    Part 1: 350 high
    Part 2: 350 high
    Part 3: 350 high
    Agree: button "Agree"

Open -> Sure: opens
Agree -> Sure: closes
`;
  const trying = await Trying.board(page, { text, places: { Home: [0, 0] } });
  const { board } = trying;
  const [x, y] = await board.spot("Home", 0, 0);
  await board.press([x + 62, y - 15]);
  const onBoard = await board.where("Home.Sure");
  const pageOnBoard = await board.where("Home");
  const zoom = pageOnBoard.wide / 390;
  expect(onBoard.high / zoom).toBeGreaterThan(1050);

  await trying.start("Home");
  const dialog = page.locator(".over dialog.o > [class^=b]");
  const triedBox = await dialog.boundingBox();
  expect(triedBox?.height ?? 999).toBeLessThanOrEqual(620.5);
  const agree = trying.button("Agree");
  await agree.scrollIntoViewIfNeeded();
  await expect(agree).toBeInViewport({ ratio: 0.95 });
  await agree.click();
  await expect(page.locator(".over dialog.o")).toBeHidden();
  await trying.button("Open").click();
  await agree.scrollIntoViewIfNeeded();
  await expect(agree).toBeInViewport({ ratio: 0.95 });
  await agree.click();
  await expect(page.locator(".over dialog.o")).toBeHidden();
});

test("opening a dialog gives the focus to its first control ahead of any scroller, or to the scroller when it has none", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 420 });
  const text = `Home: screen, 390 x 420
  Open whole: button "Open whole"
  Open list: button "Open list"
  Open words: button "Open words"
  Whole: 320 wide, over Home, middle
    Heading: title "Whole"
    Part 1: 300 high
    Topic: field "Subject"
    Done: button "Done"
  With list: 320 wide, over Home, middle
    Heading: title "With list"
    Terms: scrolls
      Note 1: text "Read carefully"
      Note 2: 300 high
    Confirm: button "Confirm"
  Words only: 320 wide, over Home, middle
    Heading: title "Words only"
    Long 1: 300 high
    Long 2: 300 high
    Close: button "Close", disabled

Open whole -> Whole: opens
Done -> Whole: closes
Open list -> With list: opens
Confirm -> With list: closes
Open words -> Words only: opens
Close -> Words only: closes
`;
  await playInApp(page, text, "Home", [390, 420]);
  await page.getByRole("button", { name: "Open whole" }).click();
  await expect(page.getByRole("textbox", { name: "Subject" })).toBeFocused();
  await page.getByRole("button", { name: "Done" }).click();

  await page.getByRole("button", { name: "Open list" }).click();
  await expect(page.getByRole("button", { name: "Confirm" })).toBeFocused();
  await page.getByRole("button", { name: "Confirm" }).click();

  await page.getByRole("button", { name: "Open words" }).click();
  await expect(page.locator("dialog[open] .w")).toBeFocused();
});

for (const isPlain of [false, true]) {
  test(`above a phone's keys, a list makes room for a field that grows (drawn by the ${isPlain ? "browser" : "engine"})`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(String(error.stack ?? error)));
    page.on("console", (said) => {
      if (said.text().includes("apart")) {
        errors.push(said.text());
      }
    });
    await page.setViewportSize(WINDOWS.phone);
    const cover = await keyboardOf(page);
    const people = Array.from({ length: 14 }, (_, k) => `      Person ${k + 1}: 44 high`);
    const text = `Home: screen, 390 x 844
  Open: button "Open"
  Share: 340 wide, over Home, middle
    Heading: title "Share it"
    People: scrolls
${people.join("\n")}
    Message: field "Say something", up to 5 lines
    Send: button "Send"

Open -> Share: opens
Send -> Share: closes
`;
    await playInApp(page, text, "Home", [390, 844]);
    if (isPlain) {
      await page.evaluate(() => (window as unknown as { tried: TriedLab }).tried.setPlain(true));
      await expect(page.locator(".qd > canvas")).toBeHidden();
    }
    await page.getByRole("button", { name: "Open", exact: true }).click();
    const field = page.getByRole("textbox", { name: "Say something" });
    await expect(field).toBeFocused();
    await cover(364);
    const bottom = 844 - 364;
    const things = [
      page.getByRole("heading", { name: "Share it" }),
      field,
      page.getByRole("button", { name: "Send", exact: true }),
    ];
    const list = page.locator("dialog[open] .v");
    const highOf = async (one: typeof field): Promise<number> =>
      (await one.boundingBox())?.height ?? 0;
    const expectInSight = async (says: string): Promise<void> => {
      for (const thing of things) {
        const box = await thing.boundingBox();
        expect(box?.y ?? -1, says).toBeGreaterThanOrEqual(0);
        expect((box?.y ?? 0) + (box?.height ?? 999), says).toBeLessThanOrEqual(bottom);
      }
      // The line that somebody writes right now is the last one, and none of it is cut off.
      const below = await field.evaluate(
        (one) => one.scrollHeight - one.clientHeight - one.scrollTop,
      );
      expect(Math.abs(below), says).toBeLessThanOrEqual(1);
    };
    await expect.poll(() => highOf(list)).toBeLessThan(14 * 44);
    await expectInSight("before the first line");
    // Somebody has scrolled the list, and goes on seeing the same there.
    await scrollThere(list, 130);
    const topOf = (): Promise<number> =>
      list.evaluate(
        (one) => one.querySelector(".in > :nth-child(4)")?.getBoundingClientRect().top ?? -1,
      );
    const top = await topOf();
    await page.waitForTimeout(200);
    let [wasField, wasList] = [await highOf(field), await highOf(list)];
    for (let line = 1; line <= 5; line++) {
      if (line > 1) {
        await page.keyboard.press("Shift+Enter");
      }
      await page.keyboard.type(`Line ${line}`);
      await expectInSight(`line ${line}`);
      const [now, room] = [await highOf(field), await highOf(list)];
      // The dialog is as high as it can be already. So whatever the field takes, the list gives.
      expect(room - wasList, `line ${line}`).toBeCloseTo(wasField - now, 0);
      expect(now > wasField, `line ${line}`).toBe(line > 1);
      expect(await topOf(), `line ${line}`).toBeCloseTo(top, 0);
      [wasField, wasList] = [now, room];
    }
    expect(wasList).toBeGreaterThan(0);
    // A frame later, the engine has laid it out as well. It would say if it came to other numbers.
    await page.waitForTimeout(200);
    expect(errors).toEqual([]);
  });
}
