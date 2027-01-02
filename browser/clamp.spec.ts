// Line-clamped text ("…"), row shrinking, live resize restoration, hover/focus hints,
// cross-ruler 500-case truncation parity, performance counts, and board editor "Lines".
import { expect, type Page, test } from "playwright/test";
import type { ClampApp, ClampState } from "./clamp-app";
import { costs, countIn, NOTHING, PICTURE, rests } from "./counts";
import { edit, field, lineOf, named } from "./editor";
import { expectSame, onScreen, photoOf } from "./pictures";
import { runApp } from "./run-app";
import { focus, nothingFor, PATIENT, quiet } from "./waits";

type Host = Window & { clampApp: ClampApp };

test.use({
  viewport: { width: 420, height: 820 },
  contextOptions: { reducedMotion: "reduce" },
});
test.beforeEach(({ page }) => {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
});

async function openClamp(
  page: Page,
  [wide, high]: readonly [number, number] = [420, 820],
  patch: Partial<ClampState> = {},
): Promise<void> {
  await page.setViewportSize({ width: wide, height: high });
  await runApp(page, "clamp-app.ts", [wide, high], false);
  if (Object.keys(patch).length > 0) {
    await page.evaluate((next) => (window as unknown as Host).clampApp.update(next), patch);
    await onScreen(page);
  }
}

test("draws clamped title, text, button, link, marks, shared rest, wraps, and low table identically in HTML and WebGL", async ({
  page,
}, info) => {
  await openClamp(page, [420, 820]);
  // Intrinsic height: "Hi" with up to 3 lines is 1 line high, not 3.
  const shortH = await page
    .locator(".qd p")
    .filter({ hasText: /^Hi$/ })
    .evaluate((el) => el.getBoundingClientRect().height);
  expect(shortH).toBeLessThanOrEqual(26);
  // Clamped body with up to 3 lines caps at 3 lines.
  const bodyH = await page
    .locator(".qd p")
    .filter({ hasText: "Milk, eggs" })
    .evaluate((el) => el.getBoundingClientRect().height);
  expect(bodyH).toBeLessThanOrEqual(72);
  expect(bodyH).toBeGreaterThanOrEqual(60);

  const engine = await photoOf(page);
  await page.evaluate(() => (window as unknown as Host).clampApp.setPlain(true));
  const html = await photoOf(page);
  await expectSame(page, info, { html, engine }, { close: 110 });

  // RTL: Arabic clamped text automatically resolves dir="auto" -> direction: rtl and ends in "…"
  // at the reading end (left) in both HTML and WebGL.
  await page.evaluate(() => {
    const app = (window as unknown as Host).clampApp;
    app.setPlain(false);
    app.update({
      menu: "المحادثات الأخيرة الطويلة جدا هنا",
      title: "رحلة نهاية الأسبوع إلى المنارة البعيدة على الساحل الشمالي الصخري",
      first: "رحلة نهاية الأسبوع إلى المنارة البعيدة",
      second: "الحليب والبيض والخبز والقهوة والشاي",
      more: "اقرأ القصة الكاملة عند الميناء القديم",
      body: "الحليب والبيض والخبز والقهوة والشاي والسكر والزبدة والملح والدقيق والعسل والمربى والتفاح والكمثرى والجبن واللبن والليمون والبرتقال والسبانخ والجزر والطماطم والبصل والبطاطا والخيار والخس والفلفل والنعناع",
      short: "أهلا",
      items: [
        { id: "1", name: "رحلة نهاية الأسبوع إلى المنارة البعيدة عبر الخليج", when: "Jan 2" },
        { id: "2", name: "قصير", when: "Jan 3" },
      ],
      bottom: "زر طويل جدا يقف عند الحافة السفلية للشاشة حتى يظهر التلميح فوقه",
    });
  });
  await quiet(page);
  expect(await page.locator(".qd h1 > .in").evaluate((el) => getComputedStyle(el).direction)).toBe(
    "rtl",
  );
  const rtlEngine = await photoOf(page);
  await page.evaluate(() => (window as unknown as Host).clampApp.setPlain(true));
  const rtlHtml = await photoOf(page);
  await expectSame(
    page,
    info,
    { html: rtlHtml, engine: rtlEngine },
    { close: 120, allow: info.project.name.startsWith("webkit") ? 0.0005 : 0 },
  );
});

test("shrinks clamped boxes and button.row containers across widths while keeping icons and siblings intact", async ({
  page,
}) => {
  await openClamp(page, [560, 820]);
  const measure = () =>
    page.evaluate(() => {
      const find = (sel: string, text: string) =>
        [...document.querySelectorAll<HTMLElement>(sel)].find((el) =>
          el.textContent?.includes(text),
        );
      const w = (el: HTMLElement | undefined) => el?.getBoundingClientRect().width ?? 0;
      return {
        settings: w(find(".qd button", "Settings")),
        icon: w(find(".qd p", "⌄")),
        menu: w(find(".qd button", "Chats and more")),
        go: w(find(".qd button", "Go")),
        first: w(find(".qd p", "Weekend trip to the lighthouse on the rocky coast")),
        second: w(find(".qd button", "Milk, eggs")),
      };
    });

  const wide = await measure();
  expect(wide.settings).toBeGreaterThan(50);
  expect(wide.icon).toBeGreaterThan(4);
  expect(wide.go).toBeGreaterThan(20);

  for (const width of [460, 380, 300, 240]) {
    await page.setViewportSize({ width, height: 820 });
    await page.evaluate((w) => (window as unknown as Host).clampApp.setSize(w, 820), width);
    await onScreen(page);
    const now = await measure();
    // Unclamped siblings and icon keep their exact full natural widths.
    expect(now.settings).toBeCloseTo(wide.settings, 0);
    expect(now.icon).toBeCloseTo(wide.icon, 0);
    expect(now.go).toBeCloseTo(wide.go, 0);
    // Clamped boxes shrink below their natural widths.
    expect(now.first).toBeLessThan(wide.first);
    expect(now.second).toBeLessThan(wide.second);
  }
});

test("restores clipped words cleanly when widening the window and re-clips when narrowing again", async ({
  page,
}, info) => {
  await openClamp(page, [260, 820], { title: "Weekend trip to the lighthouse" });
  const isTitleClipped = () =>
    page
      .locator(".qd h1 > .in")
      .evaluate(
        (el) => el.scrollWidth > el.clientWidth + 0.5 || el.scrollHeight > el.clientHeight + 0.5,
      );

  expect(await isTitleClipped()).toBe(true);

  // Widen to 820px: full title comes back in both HTML and WebGL.
  await page.setViewportSize({ width: 820, height: 820 });
  await page.evaluate(() => (window as unknown as Host).clampApp.setSize(820, 820));
  await expect.poll(isTitleClipped).toBe(false);
  await quiet(page);
  const wideEngine = await photoOf(page);
  await page.evaluate(() => (window as unknown as Host).clampApp.setPlain(true));
  const wideHtml = await photoOf(page);
  await expectSame(page, info, { html: wideHtml, engine: wideEngine }, { close: 110 });

  // Narrow back to 260px: truncates again identically in HTML and WebGL.
  await page.evaluate(() => {
    const app = (window as unknown as Host).clampApp;
    app.setPlain(false);
    app.setSize(260, 820);
  });
  await page.setViewportSize({ width: 260, height: 820 });
  await expect.poll(isTitleClipped).toBe(true);
  await quiet(page);
  const narrowEngine = await photoOf(page);
  await page.evaluate(() => (window as unknown as Host).clampApp.setPlain(true));
  const narrowHtml = await photoOf(page);
  await expectSame(page, info, { html: narrowHtml, engine: narrowEngine }, { close: 110 });
});

test("keeps full accessible words in DOM and shows hover/focus hint only when clipped", async ({
  page,
}) => {
  const fullTitle = "Weekend trip to the lighthouse on the rocky northern coast";
  await openClamp(page, [360, 820], { title: fullTitle });

  // Screen readers & copy keep the full words in the DOM.
  const heading = page.getByRole("heading", { name: fullTitle });
  await expect(heading).toBeVisible();
  expect(await heading.textContent()).toBe(fullTitle);

  const tip = page.locator(".qd-tip");
  await expect(tip).toBeHidden();

  // Resting pointer on clipped title opens the hint with aria-hidden="true" and full plain text.
  await heading.hover();
  await expect(tip).toBeVisible(PATIENT);
  expect(await tip.getAttribute("aria-hidden")).toBe("true");
  expect(await tip.textContent()).toBe(fullTitle);

  // WCAG 1.4.13 Hoverable: moving pointer onto the tip itself keeps it open.
  await tip.hover();
  await nothingFor(page, 250);
  await expect(tip).toBeVisible();

  // Escape dismisses the hint.
  await page.keyboard.press("Escape");
  await expect(tip).toBeHidden();

  // Hovering a non-clipped box ("Hi") stays completely silent.
  const shortText = page.locator(".qd p").filter({ hasText: /^Hi$/ });
  await shortText.hover();
  await nothingFor(page, 650);
  await expect(tip).toBeHidden();

  // Unclipped title containing inline <code> must NOT trigger a false-positive tooltip at zoom = 1.
  const plainCode = page.getByRole("heading", { name: /Tag v1\.0/ });
  await plainCode.hover();
  await nothingFor(page, 650);
  await expect(tip).toBeHidden();

  // Keyboard focus on a clipped button opens the hint immediately; blur closes it.
  const bottomBtn = page.getByRole("button", { name: /A long button label standing/ });
  await focus(bottomBtn);
  await expect(tip).toBeVisible();
  // Bottom button near the lower edge flips the hint above the button.
  const [btnBox, tipBox] = await Promise.all([bottomBtn.boundingBox(), tip.boundingBox()]);
  expect(btnBox && tipBox).toBeTruthy();
  expect((tipBox?.y ?? 0) + (tipBox?.height ?? 0)).toBeLessThanOrEqual((btnBox?.y ?? 0) + 1);
  // Focusing an unclamped sibling hides the hint.
  await focus(page.getByRole("button", { name: "Settings" }));
  await expect(tip).toBeHidden();

  // Widening while a hint is open hides the hint once words fit.
  await page.evaluate(() =>
    (window as unknown as Host).clampApp.update({ title: "Weekend trip to the lighthouse" }),
  );
  await page.locator(".qd h1").hover();
  await expect(tip).toBeVisible(PATIENT);
  await page.setViewportSize({ width: 820, height: 820 });
  await page.evaluate(() => (window as unknown as Host).clampApp.setSize(820, 820));
  await expect(tip).toBeHidden();
});

test("tooltip respects zoom != 1 and sets dir=auto for RTL hints", async ({ page }) => {
  await openClamp(page, [420, 820]);
  const tip = page.locator(".qd-tip");

  for (const scale of [1.25, 0.75]) {
    await page.setViewportSize({
      width: Math.ceil(420 * Math.max(1, scale)) + 40,
      height: Math.ceil(820 * Math.max(1, scale)) + 40,
    });
    await page.evaluate((s) => (window as unknown as Host).clampApp.setZoom(s), scale);
    await onScreen(page);

    // Unclipped 1-line title with inline <code> stays silent at zoom != 1.
    await page.getByRole("heading", { name: /Tag v1\.0/ }).hover();
    await nothingFor(page, 650);
    await expect(tip).toBeHidden();

    // Unclipped short text ("Hi") stays silent at zoom != 1.
    await page.locator(".qd p").filter({ hasText: /^Hi$/ }).hover();
    await nothingFor(page, 650);
    await expect(tip).toBeHidden();

    // Clipped 1-line title still opens the tooltip at zoom != 1.
    await page.locator(".qd h1").hover();
    await expect(tip).toBeVisible(PATIENT);
    await page.keyboard.press("Escape");
    await expect(tip).toBeHidden();
  }

  // Arabic RTL hint gets dir="auto" so mixed digits/punctuation render RTL.
  await page.setViewportSize({ width: 420, height: 820 });
  await page.evaluate(() => {
    const app = (window as unknown as Host).clampApp;
    app.setZoom(1);
    app.update({
      title: "رحلة نهاية الأسبوع 123 إلى المنارة البعيدة على الساحل الشمالي الصخري!",
    });
  });
  await onScreen(page);
  await page.locator(".qd h1").hover();
  await expect(tip).toBeVisible(PATIENT);
  expect(await tip.getAttribute("dir")).toBe("auto");
  expect(await tip.evaluate((el) => getComputedStyle(el).direction)).toBe("rtl");
});

interface ColBox {
  readonly left: number;
  readonly right: number;
  readonly width: number;
}
const rowRects = (page: Page): Promise<readonly (readonly ColBox[])[]> =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("[role=row]")].map((r) =>
      [...r.children].map((c) => {
        const box = getComputedStyle(c).display === "contents" ? (c.firstElementChild ?? c) : c;
        const rect = box.getBoundingClientRect();
        return { left: rect.left, right: rect.right, width: rect.width };
      }),
    ),
  );

test("static [data-grid] clamped button tables keep column floors without overlap or hydration jump", async ({
  page,
}) => {
  await openClamp(page, [420, 400]);
  await page.evaluate(() => (window as unknown as Host).clampApp.writeTable("button", 120));
  await onScreen(page);
  const before = await rowRects(page);
  expect(before).toHaveLength(2);
  for (const row of before) {
    const [first, second] = [row[0] as ColBox, row[1] as ColBox];
    expect(first.width).toBeGreaterThanOrEqual(24);
    expect(first.right).toBeLessThanOrEqual(second.left + 0.5);
  }
  await page.evaluate(() => (window as unknown as Host).clampApp.hydrateTable());
  await onScreen(page);
  const after = await rowRects(page);
  const [b0, b1] = [before[0]?.[0] as ColBox, before[0]?.[1] as ColBox];
  const [a0, a1] = [after[0]?.[0] as ColBox, after[0]?.[1] as ColBox];
  expect(a0.width).toBeCloseTo(b0.width, 0);
  expect(a1.left).toBeCloseTo(b1.left, 0);
});

test("static [data-grid] tables shrink isRowList clamped cells and allow fitting clamp > 1 in low rows", async ({
  page,
}) => {
  await openClamp(page, [420, 400]);
  // Clamped cells inside isRowList shrink cleanly in both static [data-grid] and hydrated tables.
  await page.evaluate(() => (window as unknown as Host).clampApp.writeTable("rowlist", 240));
  await onScreen(page);
  const overflowOf = () =>
    page
      .locator("[role=table]")
      .locator("xpath=..")
      .evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(await overflowOf()).toBeLessThanOrEqual(1);
  await page.evaluate(() => (window as unknown as Host).clampApp.hydrateTable());
  await onScreen(page);
  expect(await overflowOf()).toBeLessThanOrEqual(1);

  // Low table row: fitting clamp=2 wraps to 2 lines in static [data-grid], while non-fitting clamp=3 stays 1 line.
  await page.evaluate(() => (window as unknown as Host).clampApp.writeTable("lowclamp", 220));
  await onScreen(page);
  const boxes = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("[role=row] p > .in")].map((el) => ({
      h: el.getBoundingClientRect().height,
      ws: getComputedStyle(el).whiteSpace,
    })),
  );
  expect(boxes[0]?.ws).toBe("pre-wrap");
  expect(boxes[0]?.h).toBeGreaterThanOrEqual(30);
  expect(boxes[1]?.ws).toBe("pre");
  expect(boxes[1]?.h).toBeLessThanOrEqual(20);
});

test("500 random clamped texts keep line budgets, clip parity, and well-formed graphemes across rulers", async ({
  page,
}) => {
  await openClamp(page, [420, 740]);
  const res = await page.evaluate(() => (window as unknown as Host).clampApp.checkRandom(500));
  expect(res.checked).toBe(500);
  expect(res.badSurrogates, res.worstSample).toBe(0);
  expect(res.lineOverflows, res.worstSample).toBe(0);
  expect(res.clipMismatches, res.worstSample).toBe(0);
});

test("updating clamped words costs 1 picture and moving across non-clipped boxes costs nothing", async ({
  page,
}) => {
  await countIn(page);
  await openClamp(page, [420, 740]);
  await rests(page);

  await costs(
    page,
    () =>
      page.evaluate(() =>
        (window as unknown as Host).clampApp.update({
          title: "An even longer weekend trip to the lighthouse on the distant northern peninsula",
        }),
      ),
    PICTURE,
  );

  // Moving and resting across non-clipped text ("Hi") costs 0 pictures, 0 frames, 0 DOM writes.
  const box = await page.locator(".qd p").filter({ hasText: /^Hi$/ }).boundingBox();
  expect(box).toBeTruthy();
  await costs(
    page,
    async () => {
      await page.mouse.move((box?.x ?? 10) + 5, (box?.y ?? 10) + 5, { steps: 6 });
      await nothingFor(page, 650);
    },
    NOTHING,
  );
});

test("board editor exposes Lines (At most) for title, text, button, and link and writes normalized notation", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const drawn = `Page: screen, 390 x 844
  Heading: title "Weekend trip to the lighthouse on the rocky coast"
  Note: text "Milk, eggs, bread, coffee, tea, sugar, butter, salt"
  Go: button "Continue to the checkout"
  More: link "Read all details"
`;
  const board = await edit(page, "Page.Heading", drawn);
  const linesInput = field(board, "Lines");
  const atMost = named(board, "At most");

  // Selecting Heading shows the "Lines" row with "At most" chip OFF and placeholder "any".
  await expect(linesInput).toBeVisible();
  await expect(atMost).toHaveAttribute("aria-pressed", "false");

  // Typing 1 writes `1 line` and turns "At most" ON.
  await linesInput.fill("1");
  await linesInput.press("Enter");
  await expect(atMost).toHaveAttribute("aria-pressed", "true");
  expect(await lineOf(board, "Heading")).toContain("1 line");

  // Typing 3 normalizes to `up to 3 lines`.
  await linesInput.fill("3");
  await linesInput.press("Enter");
  expect(await lineOf(board, "Heading")).toContain("up to 3 lines");

  // Toggling "At most" OFF removes `lines`.
  await atMost.click();
  await expect(atMost).toHaveAttribute("aria-pressed", "false");
  expect(await lineOf(board, "Heading")).not.toContain("line");

  // Text, button, and link all expose "Lines" too.
  for (const path of ["Page.Note", "Page.Go", "Page.More"]) {
    await board.press(await board.spot(path, 0.2, 0.5));
    await expect(linesInput).toBeVisible();
    await expect(atMost).toBeVisible();
  }
  expect(board.errors).toEqual([]);
});
