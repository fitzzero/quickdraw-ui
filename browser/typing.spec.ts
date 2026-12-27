// Typing into a box on the board: one sees all of one's words while typing or composing, neighbors make room, and nothing
// jumps when done.
import { expect, type Locator, type Page, test } from "playwright/test";
import { Board } from "./board";

const DESK = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 780 };
const PAGE = `Page: screen, 390 x 844
  Head: 64 high
  List: 200 high
`;
const SENTENCE = "All done. The dragon sleeps, and nobody";

interface Metrics {
  readonly scrollLeft: number;
  readonly scrollTop: number;
  readonly scrollWidth: number;
  readonly clientWidth: number;
  readonly scrollHeight: number;
  readonly clientHeight: number;
  readonly fontSize: number;
  readonly box: {
    readonly x: number;
    readonly y: number;
    readonly wide: number;
    readonly high: number;
  };
}

const metricsOf = (field: Locator): Promise<Metrics> =>
  field.evaluate((el: HTMLTextAreaElement) => {
    const rect = el.getBoundingClientRect();
    return {
      scrollLeft: el.scrollLeft,
      scrollTop: el.scrollTop,
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
      scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight,
      fontSize: Number.parseFloat(getComputedStyle(el).fontSize),
      box: { x: rect.x, y: rect.y, wide: rect.width, high: rect.height },
    };
  });

async function checkEveryLetter(page: Page, board: Board, path: string): Promise<void> {
  const field = board.part("board > textarea");
  await expect(field).toBeFocused();
  for (const letter of SENTENCE) {
    await page.keyboard.type(letter);
    await board.rest();
    const [seen, head, target, list] = await Promise.all([
      metricsOf(field),
      board.where("Page.Head"),
      board.where(path),
      board.where("Page.List"),
    ]);
    expect(seen.scrollLeft, `after "${letter}"`).toBe(0);
    expect(seen.scrollTop, `after "${letter}"`).toBe(0);
    expect(seen.scrollWidth).toBeLessThanOrEqual(seen.clientWidth + 1);
    expect(seen.scrollHeight).toBeLessThanOrEqual(seen.clientHeight + 1);
    // The box behind the field does not peek out above or below it.
    expect(seen.box.y).toBeLessThanOrEqual(target.y + 1);
    expect(seen.box.y + seen.box.high).toBeGreaterThanOrEqual(target.y + target.high - 1);
    // Neighbors make room so nothing on the page overlaps.
    expect(head.y + head.high).toBeLessThanOrEqual(target.y + 0.5);
    expect(target.y + target.high).toBeLessThanOrEqual(list.y + 0.5);
  }
}

for (const [tool, made] of [
  ["Button", "Button"],
  ["Words", "Text"],
] as const) {
  test(`grows with every typed letter, makes room, and never jumps on Enter: ${tool}`, async ({
    page,
  }) => {
    await page.setViewportSize(DESK);
    const board = await Board.with(page, PAGE);
    const head = await board.where("Page.Head");
    const listBefore = await board.where("Page.List");
    await board.choose(tool);
    await board.press([head.x + head.wide / 2, head.y + head.high + 5]);

    await checkEveryLetter(page, board, `Page.${made}`);
    const [targetBefore, listWhileTyping] = await Promise.all([
      board.where(`Page.${made}`),
      board.where("Page.List"),
    ]);
    // Wrapped onto a second line, so the list below already stepped down while typing.
    expect(listWhileTyping.y).toBeGreaterThan(listBefore.y);

    await page.keyboard.press("Enter");
    await board.rest();
    const named = `Page.${SENTENCE.replaceAll(/[.,]/g, "")}`;
    const [targetAfter, listAfter] = await Promise.all([
      board.where(named),
      board.where("Page.List"),
    ]);
    expect(targetAfter.x).toBeCloseTo(targetBefore.x, 0);
    expect(targetAfter.y).toBeCloseTo(targetBefore.y, 0);
    expect(targetAfter.wide).toBeCloseTo(targetBefore.wide, 0);
    expect(targetAfter.high).toBeCloseTo(targetBefore.high, 0);
    expect(listAfter.y).toBeCloseTo(listWhileTyping.y, 0);
    expect(board.errors).toEqual([]);
  });
}

test("keeps letters at least 16 pixels large on a phone and from afar", async ({ page }) => {
  await page.setViewportSize(PHONE);
  const board = await Board.with(page, PAGE);
  await board.choose("Button");
  await board.press(await board.spot("Page", 0.5, 0.45));
  const field = board.part("board > textarea");
  await page.keyboard.type(SENTENCE);
  await board.rest();
  const phoneSeen = await metricsOf(field);
  expect(phoneSeen.fontSize).toBeGreaterThanOrEqual(16);
  expect(phoneSeen.box.x).toBeGreaterThanOrEqual(0);
  expect(phoneSeen.box.x + phoneSeen.box.wide).toBeLessThanOrEqual(PHONE.width);
  expect(phoneSeen.scrollLeft).toBe(0);
  expect(phoneSeen.scrollHeight).toBeLessThanOrEqual(phoneSeen.clientHeight + 1);
  await page.keyboard.press("Enter");

  await page.setViewportSize(DESK);
  for (let k = 0; k < 6; k++) {
    await page.mouse.wheel(0, 180);
  }
  await board.rest();
  await page.keyboard.press("Enter");
  await board.rest();
  const farSeen = await metricsOf(field);
  expect(farSeen.fontSize).toBeGreaterThanOrEqual(16);
  expect(farSeen.scrollLeft).toBe(0);
  expect(farSeen.scrollHeight).toBeLessThanOrEqual(farSeen.clientHeight + 1);
  expect(board.errors).toEqual([]);
});

test("counts words while they are still being composed, without jumping when chosen", async ({
  page,
  browserName,
}) => {
  await page.setViewportSize(DESK);
  const board = await Board.with(page, PAGE);
  const head = await board.where("Page.Head");
  await board.choose("Button");
  await board.press([head.x + head.wide / 2, head.y + head.high + 5]);
  const field = board.part("board > textarea");
  await expect(field).toBeFocused();
  const boxEmpty = await board.where("Page.Button");

  const composed = "にほんごのながいことばをえらぶ";
  if (browserName === "chromium") {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.imeSetComposition", {
      text: composed,
      selectionStart: composed.length,
      selectionEnd: composed.length,
    });
    await board.rest();
    const during = await metricsOf(field);
    const boxDuring = await board.where("Page.Button");
    expect(during.scrollLeft).toBe(0);
    expect(during.scrollWidth).toBeLessThanOrEqual(during.clientWidth + 1);
    expect(boxDuring.wide).toBeGreaterThan(boxEmpty.wide * 2);
    await cdp.send("Input.insertText", { text: composed });
    await board.rest();
    const boxChosen = await board.where("Page.Button");
    expect(boxChosen.wide).toBeCloseTo(boxDuring.wide, 0);
    expect(boxChosen.x).toBeCloseTo(boxDuring.x, 0);
  } else {
    await field.evaluate((el: HTMLTextAreaElement, text: string) => {
      el.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }));
      el.value = text;
      el.dispatchEvent(new CompositionEvent("compositionupdate", { data: text, bubbles: true }));
    }, composed);
    await board.rest();
    const during = await metricsOf(field);
    const boxDuring = await board.where("Page.Button");
    expect(during.scrollLeft).toBe(0);
    expect(during.scrollWidth).toBeLessThanOrEqual(during.clientWidth + 1);
    expect(boxDuring.wide).toBeGreaterThan(boxEmpty.wide * 2);
    await field.evaluate((el: HTMLTextAreaElement, text: string) => {
      el.dispatchEvent(new CompositionEvent("compositionend", { data: text, bubbles: true }));
    }, composed);
    await board.rest();
    const boxChosen = await board.where("Page.Button");
    expect(boxChosen.wide).toBeCloseTo(boxDuring.wide, 0);
    expect(boxChosen.x).toBeCloseTo(boxDuring.x, 0);
  }
  await page.keyboard.press("Enter");
  expect((await board.kept()).text).toContain(`"${composed}": button`);
  expect(board.errors).toEqual([]);
});
