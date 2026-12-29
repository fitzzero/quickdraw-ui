// When the engine can't draw, the HTML is the page. And when a board loses its card, its pointer or its window,
// nothing stays half-done.
import { expect, type JSHandle, type Page, test } from "playwright/test";
import { Board } from "./board";
import { drawnBy, flip, openPage } from "./pages";
import { expectSame } from "./pictures";
import { nothingFor, PATIENT, quiet } from "./waits";

const KEY = "chats/Chats";

type Card = JSHandle<WEBGL_lose_context | null | undefined>;
/** Takes the graphics card away from the page, and waits until it has heard of that. */
const loseCard = (page: Page): Promise<Card> =>
  page.evaluateHandle(
    () =>
      new Promise<WEBGL_lose_context | null | undefined>((then) => {
        const board = document.getElementById("board")?.firstElementChild?.shadowRoot;
        const canvas = (board ?? document).querySelector("canvas");
        const lose = canvas?.getContext("webgl2")?.getExtension("WEBGL_lose_context");
        const lost = (): void => {
          Object.assign(window, { lostAt: performance.now() });
          then(lose);
        };
        canvas?.addEventListener("webglcontextlost", lost, { once: true });
        lose?.loseContext();
      }),
  );
/** Gives it back, and waits until the page has heard of that. Says no when the browser can't make a new context. */
const giveBack = (card: Card): Promise<boolean> =>
  card.evaluate(
    (lose) =>
      new Promise<boolean>((then) => {
        const board = document.getElementById("board")?.firstElementChild?.shadowRoot;
        const canvas = (board ?? document).querySelector("canvas");
        canvas?.addEventListener("webglcontextrestored", () => then(true), { once: true });
        canvas?.addEventListener("webglcontextcreationerror", () => then(false), { once: true });
        lose?.restoreContext();
      }),
  );
/**
 * Does this, and once more on a fresh page when the browser said no. On a busy machine, Firefox does that now and then, and
 * it has nothing to do with the page. Whenever the card does come back, there's only one try.
 */
async function untilBack(
  page: Page,
  open: () => Promise<unknown>,
  attempt: () => Promise<boolean>,
): Promise<void> {
  let left = 5;
  while (!(await attempt())) {
    left--;
    expect(left, "This browser can't make a new context").toBeGreaterThan(0);
    // Some of our pages have their address behind a `#`. From one of those to the same one, nothing would be fresh.
    await page.goto("about:blank");
    await open();
  }
}

test("the HTML is the page again when the graphics card goes away", async ({ page }, info) => {
  const open = (): Promise<unknown> => openPage(page, KEY);
  await open();
  await untilBack(page, open, async () => {
    await flip(page);
    await drawnBy(page, "HTML");
    const html = await page.screenshot();
    await flip(page);
    await drawnBy(page, "Engine");

    const card = await loseCard(page);
    await drawnBy(page, "HTML");
    await expectSame(page, info, { html, engine: await page.screenshot() });
    if (!(await giveBack(card))) {
      return false;
    }
    await drawnBy(page, "Engine");
    await expectSame(page, info, { html, engine: await page.screenshot() });
    return true;
  });
});

test("a board is as before once the graphics card is back, from each side", async ({
  page,
}, info) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1000, height: 700 });
  const open = (): Promise<unknown> => page.goto("/board/index.html?demo");
  await open();
  for (const face of ["1", "2", "4"]) {
    await untilBack(page, open, async () => {
      await page.keyboard.press(face);
      await quiet(page);
      const before = await page.screenshot();
      if (!(await giveBack(await loseCard(page)))) {
        return false;
      }
      await quiet(page);
      await expectSame(page, info, { html: before, engine: await page.screenshot() });
      return true;
    });
  }
});

test("on paper, and in somebody's own colors, the HTML is the page", async ({ page }) => {
  await openPage(page, KEY);
  await page.evaluate(() => dispatchEvent(new Event("beforeprint")));
  await drawnBy(page, "HTML");
  await page.evaluate(() => dispatchEvent(new Event("afterprint")));
  await drawnBy(page, "Engine");
  await page.emulateMedia({ forcedColors: "active" });
  await drawnBy(page, "HTML");
  await page.emulateMedia({ forcedColors: "none" });
  await drawnBy(page, "Engine");
});

function watchIdle(page: Page): Promise<unknown> {
  return page.addInitScript(() => {
    const seen = { cancelled: 0, ranWhileLost: 0, isLost: false };
    Object.assign(window, { idleSeen: seen });
    const pending = new Set<number>();
    let nextId = 1;
    const timers = new Map<number, number>();
    window.requestIdleCallback = (run) => {
      const id = nextId++;
      pending.add(id);
      timers.set(
        id,
        window.setTimeout(() => {
          pending.delete(id);
          if (seen.isLost) {
            seen.ranWhileLost++;
          }
          run({ didTimeout: false, timeRemaining: () => 5 });
        }, 60),
      );
      return id;
    };
    window.cancelIdleCallback = (id) => {
      if (pending.delete(id)) {
        seen.cancelled++;
        window.clearTimeout(timers.get(id));
      }
    };
  });
}

test("stops warming letters when a board loses its graphics card", async ({ page }) => {
  await watchIdle(page);
  const board = await Board.with(page, 'Home: screen, 390 x 844\n  Head: title "Hello"\n');
  await board.where("Home");
  await quiet(page);
  // Wake Stage for one quiet frame so it arms idle letter warming, then lose the card in that same frame turn.
  const card = await page.evaluateHandle(
    () =>
      new Promise<WEBGL_lose_context | null | undefined>((done) => {
        const canvas = document
          .getElementById("board")
          ?.firstElementChild?.shadowRoot?.querySelector("canvas");
        const seen = (window as unknown as { idleSeen: { cancelled: number; isLost: boolean } })
          .idleSeen;
        canvas?.dispatchEvent(
          new WheelEvent("wheel", { deltaY: 12, bubbles: true, cancelable: true }),
        );
        requestAnimationFrame(() => {
          seen.cancelled = 0;
          canvas?.addEventListener(
            "webglcontextlost",
            () => {
              seen.isLost = true;
              done(lose);
            },
            { once: true },
          );
          const lose = canvas?.getContext("webgl2")?.getExtension("WEBGL_lose_context");
          lose?.loseContext();
        });
      }),
  );
  await nothingFor(page, 100);
  const stats = await page.evaluate(
    () => (window as unknown as { idleSeen: { cancelled: number; ranWhileLost: number } }).idleSeen,
  );
  expect(stats.cancelled).toBeGreaterThan(0);
  expect(stats.ranWhileLost).toBe(0);
  await giveBack(card);
  await board.where("Home");
  expect(board.errors).toEqual([]);
});

test("tells somebody when the graphics card stays gone, clears when it returns, and stays quiet while trying a page", async ({
  page,
}) => {
  const gone =
    "The graphics card is gone, and the board can't draw without it. Open this page again.";
  let board!: Board;
  const open = async (): Promise<Board> => {
    board = await Board.with(page, 'Home: screen, 390 x 844\n  Save: button "Save"\n');
    return board;
  };
  await open();
  await untilBack(page, open, async () => {
    const say = board.part("say");
    // One second after an unexpected loss, the sentence stands there until the card comes back. The page itself says when that
    // was, because between a test and a page, a busy machine can take longer than a second.
    const card = await loseCard(page);
    const after = await say.evaluate(async (one) => {
      while (!one.classList.contains("on")) {
        await new Promise(requestAnimationFrame);
      }
      return performance.now() - (window as unknown as { lostAt: number }).lostAt;
    });
    expect(after).toBeGreaterThan(900);
    expect(after).toBeLessThan(PATIENT.timeout / 2);
    await expect(say).toHaveText(gone);
    if (!(await giveBack(card))) {
      return false;
    }
    await expect(say).not.toHaveClass(/on/);

    // While trying a page, the board lets go of its card on purpose: nobody reads the sentence then.
    await board.choose("Try");
    await board.press(await board.spot("Home"));
    await expect(page.locator(".over")).toBeVisible();
    await nothingFor(page, 1200);
    await expect(say).not.toHaveClass(/on/);
    await page.locator(".over").getByRole("button", { name: "Back to the drawing" }).click();
    await expect(page.locator(".over")).toHaveCount(0);
    return true;
  });

  // With webglcontextcreationerror on a board that can't make a new canvas context, it says so at once.
  const say = board.part("say");
  const isSaid = await page.evaluate(() => {
    HTMLCanvasElement.prototype.getContext = (() =>
      null) as typeof HTMLCanvasElement.prototype.getContext;
    const root = document.getElementById("board")?.firstElementChild?.shadowRoot;
    const canvas = [...(root ?? document).querySelectorAll(".board > canvas")].at(-1);
    canvas?.dispatchEvent(new Event("webglcontextcreationerror"));
    return root?.querySelector(".say")?.classList.contains("on");
  });
  expect(isSaid).toBe(true);
  await expect(say).toHaveText(gone);
  expect(board.errors).toEqual([]);
});

test("lets go of a pull when capture or the window is lost, and clears a half-arrow cursor on Enter", async ({
  page,
  browserName,
}) => {
  const text = `Home: screen, 200 x 300
  Save: button "Save", 90 wide

Cart: screen, 200 x 300
`;
  const board = await Board.with(page, text, { Home: [0, 0], Cart: [300, 0] });
  await board.look("all");
  const home = await board.where("Home");
  const from = [home.x + 20, home.y - 10] as const;

  await page.evaluate(() => {
    const canvas = document
      .getElementById("board")
      ?.firstElementChild?.shadowRoot?.querySelector("canvas");
    canvas?.addEventListener("pointerdown", (event) => {
      Object.assign(window, { lastPointerId: event.pointerId });
    });
  });

  // Losing pointer capture mid-pull cancels the pull and stops dragging on unpressed moves.
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(from[0] + 60, from[1] + 40, { steps: 3 });
  await page.evaluate(() => {
    const canvas = document
      .getElementById("board")
      ?.firstElementChild?.shadowRoot?.querySelector("canvas");
    const id = (window as unknown as { lastPointerId?: number }).lastPointerId ?? 1;
    if (canvas?.hasPointerCapture(id)) {
      canvas.releasePointerCapture(id);
    } else {
      canvas?.dispatchEvent(new PointerEvent("lostpointercapture", { pointerId: id }));
    }
  });
  await page.mouse.move(from[0] + 150, from[1] + 90, { steps: 2 });
  await page.mouse.up();
  expect((await board.kept()).places["Home"]).toEqual([0, 0]);

  // Switching windows (blur) mid-pull also lets go cleanly.
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(from[0] + 60, from[1] + 40, { steps: 3 });
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await page.mouse.move(from[0] + 150, from[1] + 90, { steps: 2 });
  await page.mouse.up();
  expect((await board.kept()).places["Home"]).toEqual([0, 0]);

  // Completing a half-drawn arrow with Enter clears the crosshair cursor immediately.
  await board.choose("Arrow");
  await board.press(await board.spot("Home.Save"));
  const cursor = (): Promise<string> =>
    page.evaluate(
      () =>
        document.getElementById("board")?.firstElementChild?.shadowRoot?.querySelector("canvas")
          ?.style.cursor ?? "",
    );
  expect(await cursor()).toBe("crosshair");
  await page.keyboard.press("Enter");
  await board.rest();
  expect(await cursor()).toBe("");
  await board.choose("Select");

  if (browserName === "chromium") {
    const finger = await Board.join(page);
    // Both at once. On a slow machine the finger would rest in between, and ask for the menu.
    await Promise.all([finger.down(from), finger.move(from, [from[0] + 50, from[1] + 30], 3)]);
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    await finger.up();
    expect((await finger.kept()).places["Home"]).toEqual([0, 0]);
    // Next single-finger tap must still select, rather than entering two-finger pinch zoom.
    await finger.press(await finger.spot("Home.Save"));
    await expect(finger.button("Words: Save")).toBeVisible();
  }
  expect(board.errors).toEqual([]);
});
