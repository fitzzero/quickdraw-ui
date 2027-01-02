// Rows that go on in the next line: uniform card grids, mixed variable-height tags, 10,000-card
// virtualized grids with 2D arrow keys, ahead-of-time HTML parity, and board Wraps editing.
import { expect, type Page, test } from "playwright/test";
import type { App } from "./any-app";
import { edit, lineOf, named } from "./editor";
import { setLetters, USUAL } from "./letter-size";
import { expectSame, photoOf } from "./pictures";
import { runApp } from "./run-app";
import { focus, PATIENT } from "./waits";
import type { HarborState, WrapsApp } from "./wraps-app";

type Host = Window & { wrapsApp: WrapsApp };
type AnyHost = Window & { app: App };

test.use({
  viewport: { width: 900, height: 720 },
  contextOptions: { reducedMotion: "reduce" },
});
test.beforeEach(({ page }) => {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
});

async function openHarbor(
  page: Page,
  [wide, high]: readonly [number, number] = [900, 720],
  patch: Partial<HarborState> = {},
): Promise<void> {
  await page.setViewportSize({ width: wide, height: high });
  await runApp(page, "wraps-app.ts", [wide, high], false);
  if (Object.keys(patch).length > 0) {
    await page.evaluate((next) => (window as unknown as Host).wrapsApp.reset(next), patch);
    await expect(page.locator("canvas")).toBeVisible();
  }
}

const nextFrame = (page: Page): Promise<void> =>
  page.evaluate(
    () =>
      new Promise<void>((then) => {
        requestAnimationFrame(() => requestAnimationFrame(() => then()));
      }),
  );

interface BoxRect {
  readonly text: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

const cardRects = (page: Page): Promise<readonly BoxRect[]> =>
  page.evaluate(() => {
    const list = [...document.querySelectorAll("[role=list]")].find((el) =>
      el.textContent?.includes("Boat 1"),
    );
    return [...(list?.querySelectorAll<HTMLElement>(":scope > .r > *") ?? [])].map((el) => {
      const { x, y, width, height } = el.getBoundingClientRect();
      return { text: el.innerText.split("\n")[0] ?? "", x, y, width, height };
    });
  });

const nearPlaces = (a: readonly string[], b: readonly string[]): readonly string[] =>
  a.map((line, k) => {
    const [own, other] = [line.split(" "), (b[k] ?? "").split(" ")];
    const close = own.every(
      (part, at) => part === other[at] || Math.abs(Number(part) - Number(other[at])) < 0.12,
    );
    return close ? (b[k] ?? line) : line;
  });

test("keeps partial last-line card widths equal to cards above while 2 cards stretch across the line", async ({
  page,
}, info) => {
  await openHarbor(page, [800, 720], { cardCount: 5, catalogCount: 4 });

  const [c0, c1, c2, c3, c4] = (await cardRects(page)) as [
    BoxRect,
    BoxRect,
    BoxRect,
    BoxRect,
    BoxRect,
  ];
  expect([c0.y, c1.y]).toEqual([c1.y, c2.y]);
  expect(c3.y).toBeGreaterThan(c0.y + c0.height);
  expect(c3.x).toBeCloseTo(c0.x, 2);
  expect(c4.x).toBeCloseTo(c1.x, 2);
  expect(c3.width).toBeCloseTo(c0.width, 2);
  expect(c4.width).toBeCloseTo(c1.width, 2);
  expect(c0.height).toBeCloseTo(c1.height, 2);

  const enginePhoto = await photoOf(page);
  await page.evaluate(() => (window as unknown as Host).wrapsApp.setPlain(true));
  await nextFrame(page);
  await expectSame(page, info, { html: await photoOf(page), engine: enginePhoto }, { close: 90 });
  await page.evaluate(() => (window as unknown as Host).wrapsApp.setPlain(false));

  // With only 2 cards in the 800px viewport, empty tracks collapse and the 2 cards share the full line.
  await page.evaluate(() => (window as unknown as Host).wrapsApp.update({ cardCount: 2 }));
  await nextFrame(page);
  const [first, second] = (await cardRects(page)) as [BoxRect, BoxRect];
  expect(first.y).toBe(second.y);
  expect(first.width).toBeGreaterThan(350);
  expect(second.width).toBeCloseTo(first.width, 2);
});

test("steps cards from 3 to 2 to 1 per line and clamps narrow viewports without overflow", async ({
  page,
}) => {
  await openHarbor(page, [732, 720], { cardCount: 5, catalogCount: 4 });
  const cases = [
    [732, 3],
    [729, 3],
    [727, 2],
    [724, 2],
    [499, 2],
    [497, 1],
    [390, 1],
    [200, 1],
  ] as const;
  for (const [wide, expectedCols] of cases) {
    await page.setViewportSize({ width: wide, height: 720 });
    await page.evaluate((w) => (window as unknown as Host).wrapsApp.resizeRoot(w, 720), wide);
    await nextFrame(page);
    const rects = await cardRects(page);
    const first = rects[0] as BoxRect;
    const last = rects[rects.length - 1] as BoxRect;
    const line1Count = rects.filter((r) => Math.abs(r.y - first.y) < 1).length;
    expect(line1Count, `columns at ${wide}px`).toBe(expectedCols);
    expect(last.width, `last card at ${wide}px`).toBeCloseTo(first.width, 2);
  }
  const overflows = await page.evaluate(() => {
    const app = document.getElementById("app") as HTMLElement;
    return app.scrollWidth > app.clientWidth;
  });
  expect(overflows).toBe(false);
});

test("matches ahead-of-time write() HTML before JS loads, flattens tags with no empty gap, and handles larger letters and 2D tag keys", async ({
  page,
}, info) => {
  await openHarbor(page, [420, 720]);

  // Ahead-of-time `write()` places before `play()` match live `play()` places, including non-hollow button grids at 790px.
  const [written, hydrated] = await page.evaluate(() => {
    const { wrapsApp } = window as unknown as Host;
    wrapsApp.resizeRoot(420, 720);
    wrapsApp.writeOnly({ cardCount: 5, catalogCount: 4 });
    const before = wrapsApp.places();
    wrapsApp.hydrate(false);
    return [before, wrapsApp.places()] as const;
  });
  expect(nearPlaces(written, hydrated)).toEqual(hydrated);

  await page.setViewportSize({ width: 790, height: 720 });
  const [writtenButtons, hydratedButtons] = await page.evaluate(() => {
    const { wrapsApp } = window as unknown as Host;
    wrapsApp.resizeRoot(790, 720);
    wrapsApp.writeOnly({ actions: true, cardCount: 4, catalogCount: 4 });
    const before = wrapsApp.places();
    wrapsApp.hydrate(false);
    return [before, wrapsApp.places()] as const;
  });
  expect(nearPlaces(writtenButtons, hydratedButtons)).toEqual(hydratedButtons);

  await page.setViewportSize({ width: 420, height: 720 });
  await page.evaluate(() => (window as unknown as Host).wrapsApp.resizeRoot(420, 720));

  // Empty Tag list leaves no phantom gap between All and Clear.
  await page.evaluate(() =>
    (window as unknown as Host).wrapsApp.update({ tags: [], filtered: true }),
  );
  await nextFrame(page);
  const gapBetweenAllAndClear = await page.evaluate(() => {
    const all = [...document.querySelectorAll("button")].find((b) => b.textContent === "All");
    const clear = [...document.querySelectorAll("button")].find((b) => b.textContent === "Clear");
    return (clear?.getBoundingClientRect().left ?? 0) - (all?.getBoundingClientRect().right ?? 0);
  });
  expect(gapBetweenAllAndClear).toBeCloseTo(10, 1);

  // Restore variable-height tags (including a 2-line tag centered beside 1-line tags) and step between lines with ArrowDown/ArrowUp.
  await page.evaluate(() =>
    (window as unknown as Host).wrapsApp.update({
      tags: ["Sloops", "Wooden ketches\nwith two masts", "Dinghies", "Schooners", "Yawls"],
    }),
  );
  await nextFrame(page);
  const firstTag = page.getByRole("button", { name: "Sloops" });
  await focus(firstTag);
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(":focus")).toContainText("Wooden ketches");
  await page.keyboard.press("ArrowDown");
  const downText = await page.locator(":focus").innerText();
  expect(["Dinghies", "Schooners", "Yawls"]).toContain(downText);
  await page.keyboard.press("ArrowUp");
  await expect(page.locator(":focus")).toHaveText(/Sloops|Wooden ketches/);

  // Open wrapping multi-select choice toggles options across wrapped lines, and larger(bones, 2) agrees between Engine and HTML.
  await page.getByRole("checkbox", { name: "Ash oars" }).click();
  await expect(page.getByRole("checkbox", { name: "Ash oars" })).toBeChecked();
  await page.evaluate(() =>
    (window as unknown as Host).wrapsApp.reset({ cardCount: 3, catalogCount: 3 }, { larger: 2 }),
  );
  await expect(page.locator("canvas")).toBeVisible();
  const largeEngine = await photoOf(page);
  await page.evaluate(() => (window as unknown as Host).wrapsApp.setPlain(true));
  await nextFrame(page);
  await expectSame(page, info, { html: await photoOf(page), engine: largeEngine }, { close: 90 });
});

test("virtualizes 10,000 wrapped cards under 200 DOM rows, keeps held focus from shifting columns, anchors resize, and navigates 2D keys", async ({
  page,
}) => {
  await openHarbor(page, [760, 720], { tags: [], cardCount: 0, catalogCount: 10_000 });
  const scroller = page.locator(".v");
  const catalogList = scroller.locator("[role=list]");
  await expect(catalogList).toHaveAttribute("data-cols", "3");

  // Mounts at most MOST (200) .r elements for 10,000 items, filling all 3 columns across the entire viewport on frame 1 before any scroll.
  const mountedRows = catalogList.locator(":scope > .r");
  const initialCount = await mountedRows.count();
  expect(initialCount).toBeGreaterThanOrEqual(15);
  expect(initialCount).toBeLessThanOrEqual(200);
  await expect(mountedRows.first()).toHaveAttribute("aria-setsize", "10000");
  await expect(mountedRows.first()).toHaveAttribute("aria-posinset", "1");
  await expect(catalogList.getByRole("button", { name: /^Berth 15\b/ })).toBeVisible();

  // Transitioning from 0 items (hidden :empty) to 10,000 items also measures full width and fills all 3 columns on frame 1.
  await page.evaluate(() => (window as unknown as Host).wrapsApp.update({ catalogCount: 0 }));
  await expect(catalogList).toBeHidden();
  await page.evaluate(() => (window as unknown as Host).wrapsApp.update({ catalogCount: 10_000 }));
  await expect(catalogList).toHaveAttribute("data-cols", "3");
  await expect(catalogList.getByRole("button", { name: /^Berth 15\b/ })).toBeVisible();

  // 2D keyboard navigation across 3 columns: Berth 1 -> Right -> Berth 2 -> Down -> Berth 5 -> Up -> Berth 2 -> End -> Berth 10000 -> Up -> Berth 9997 -> Home -> Berth 1.
  const berth1 = catalogList.getByRole("button", { name: /^Berth 1\b/ });
  await focus(berth1);
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(":focus")).toContainText("Berth 2");
  await page.keyboard.press("ArrowDown");
  await expect(page.locator(":focus")).toContainText("Berth 5");
  await page.keyboard.press("ArrowUp");
  await expect(page.locator(":focus")).toContainText("Berth 2");
  await page.keyboard.press("End");
  await expect(page.locator(":focus")).toContainText("Berth 10000", PATIENT);
  await page.keyboard.press("ArrowUp");
  await expect(page.locator(":focus")).toContainText("Berth 9997");
  await page.keyboard.press("Home");
  await expect(page.locator(":focus")).toContainText("Berth 1", PATIENT);

  // Hold focus on Berth 1 (col 0) and scroll far down: Berth 1 stays held in DOM, total rows stay bounded, and visible columns do not shift.
  await scroller.evaluate((el) => {
    el.scrollTop = 12_000;
  });
  await nextFrame(page);
  await expect(berth1).toBeFocused();
  expect(await mountedRows.count()).toBeLessThanOrEqual(201);
  const aligned = await catalogList.evaluate((listEl) => {
    const rows = [...listEl.querySelectorAll<HTMLElement>(":scope > .r")];
    return rows
      .filter((r) => Number(r.getAttribute("aria-posinset")) > 10)
      .slice(0, 6)
      .map((r) => ({
        nth: Number(r.getAttribute("aria-posinset")) - 1,
        left: Math.round(r.getBoundingClientRect().left - listEl.getBoundingClientRect().left),
      }));
  });
  for (const item of aligned) {
    if (item.nth % 3 === 0) {
      expect(item.left).toBe(0);
    } else {
      expect(item.left).toBeGreaterThan(200);
    }
  }

  // Scroll anchoring across 3-column to 1-column resize keeps a visible card in view.
  const visibleBefore = await scroller.evaluate((view) => {
    const { top, bottom } = view.getBoundingClientRect();
    const hit = [...view.querySelectorAll<HTMLElement>(".r > *")].find((el) => {
      const r = el.getBoundingClientRect();
      return r.top >= top && r.bottom <= bottom;
    });
    return hit?.innerText.split("\n")[0] ?? "";
  });
  expect(visibleBefore).toMatch(/^Berth \d+$/);

  await page.setViewportSize({ width: 390, height: 720 });
  await page.evaluate(() => (window as unknown as Host).wrapsApp.resizeRoot(390, 720));
  await nextFrame(page);
  await expect(catalogList).toHaveAttribute("data-cols", "1");

  const stillSeen = await scroller.evaluate((view, target) => {
    const { top, bottom } = view.getBoundingClientRect();
    return [...view.querySelectorAll<HTMLElement>(".r > *")].some((el) => {
      const r = el.getBoundingClientRect();
      return el.innerText.startsWith(`${target}\n`) && r.bottom > top - 40 && r.top < bottom + 40;
    });
  }, visibleBefore);
  expect(stillSeen).toBe(true);
});

test("toggles Wraps in the board editor, wraps cards onto line 2, and resizes and drops on line 2 cleanly", async ({
  page,
}) => {
  const BOARD_PAGE = `Home: screen, 390 x 844
  Deck: row, 100 high
    One: 150 x 50
    Two: 150 x 50
    Three: 150 x 50
  Extra: button "Add", 90 wide
`;
  const board = await edit(page, "Home.Deck", BOARD_PAGE);
  const beforeThree = await board.where("Home.Deck.Three");
  const beforeOne = await board.where("Home.Deck.One");
  expect(Math.abs(beforeThree.y - beforeOne.y)).toBeLessThan(2);

  // Turn Wraps on in the editor: Three moves onto line 2 below One.
  await named(board, "Wraps").click();
  await expect.poll(() => lineOf(board, "Deck")).toBe("Deck: 100 high, row, wraps");
  const afterOne = await board.where("Home.Deck.One");
  const afterThree = await board.where("Home.Deck.Three");
  expect(afterThree.y).toBeGreaterThan(afterOne.y + afterOne.high);
  expect(afterThree.x).toBeCloseTo(afterOne.x, 1);

  // Pull Three's right edge wider on line 2 without clamping to 8px.
  await board.press([afterThree.x + afterThree.wide / 2, afterThree.y + afterThree.high / 2]);
  const zoom = (await board.where("Home")).wide / 390;
  const rightEdge: readonly [number, number] = [
    afterThree.x + afterThree.wide,
    afterThree.y + afterThree.high / 2,
  ];
  await board.pull(rightEdge, [rightEdge[0] + 60 * zoom, rightEdge[1]], 6);
  const widened = await board.where("Home.Deck.Three");
  expect(widened.wide).toBeGreaterThan(afterThree.wide + 40 * zoom);

  // Drag Extra onto line 2 to the right of Three.
  const extraCenter = await board.spot("Home.Extra", 0.5, 0.5);
  await board.pull(
    extraCenter,
    [widened.x + widened.wide + 30 * zoom, widened.y + widened.high / 2],
    6,
  );
  await expect.poll(async () => (await board.kept()).text).toContain("    Three:");
  expect((await board.kept()).text).toMatch(
    /Deck: 100 high, row, wraps[\s\S]*Three:[\s\S]*Extra: button "Add"/,
  );
  expect(board.errors).toEqual([]);
});

test("keeps lifted many overlays positioned on wrapping screens and scales intrinsic wrapping list min-width ahead of script load", async ({
  page,
}) => {
  const PAGE = `Home: screen, 520 x 720, row, wraps
  AtLeft: row, wraps, left
    Banner: 450 wide, 24 high
    Act: button "Launch", example, 200 wide, rest, many
    Save: button "Save"
  Toast: row, many, over Home, bottom
    Note: text "Saved", example
`;
  await page.setViewportSize({ width: 520, height: 720 });
  await runApp(page, "any-app.ts", [520, 720], true);
  const [size] = await page.evaluate((text) => (window as unknown as AnyHost).app.take(text), PAGE);
  expect(size).toBeDefined();
  if (!size) {
    return;
  }

  for (const by of [1, 2] as const) {
    const [boxes, ...diffs] = await page.evaluate(
      ([asked, scale]) =>
        (window as unknown as AnyHost).app.compare({ screen: "Home" }, asked, scale),
      [size, by] as const,
    );
    expect(boxes, `boxes at ${by}x`).toBeGreaterThan(0);
    expect(diffs, `engine vs HTML diffs at ${by}x`).toEqual([]);
  }

  await setLetters(page, USUAL * 2);
  const [written, hydrated, wrappedBeforeJs] = await page.evaluate((asked) => {
    const { app } = window as unknown as AnyHost;
    app.clear(asked);
    app.write({ screen: "Home" });
    const before = app.places();
    const buttons = [...document.querySelectorAll("button")];
    const launch = buttons.find((b) => b.textContent?.includes("Launch"));
    const save = buttons.find((b) => b.textContent === "Save");
    const wrapped =
      (save?.getBoundingClientRect().top ?? 0) >= (launch?.getBoundingClientRect().bottom ?? 0);
    app.play();
    return [before, app.places(), wrapped] as const;
  }, size);
  expect(wrappedBeforeJs).toBe(true);
  expect(nearPlaces(written, hydrated)).toEqual(hydrated);
});
