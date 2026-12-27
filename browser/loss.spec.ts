// When the engine can't draw, the HTML is the page. And when a board loses its card, its pointer or its window,
// nothing stays half-done.
import { expect, type Page, test } from "playwright/test";
import { Board, quiet } from "./board";
import { drawnBy, flip, openPage } from "./pages";
import { expectSame } from "./pictures";

const KEY = "chats/Chats";

/** Takes the graphics card away from the page. What comes back gives it back. */
async function loseCard(page: Page): Promise<() => Promise<void>> {
  const card = await page.evaluateHandle(() => {
    const board = document.getElementById("board")?.firstElementChild?.shadowRoot;
    const canvas = (board ?? document).querySelector("canvas");
    const lose = canvas?.getContext("webgl2")?.getExtension("WEBGL_lose_context");
    lose?.loseContext();
    return lose;
  });
  return () => card.evaluate((lose) => lose?.restoreContext());
}

test("the HTML is the page again when the graphics card goes away", async ({ page }, info) => {
  await openPage(page, KEY);
  await flip(page);
  await drawnBy(page, "HTML");
  const html = await page.screenshot();
  await flip(page);
  await drawnBy(page, "Engine");

  const giveBack = await loseCard(page);
  await drawnBy(page, "HTML");
  await expectSame(page, info, { html, engine: await page.screenshot() });
  await giveBack();
  await drawnBy(page, "Engine");
  await expectSame(page, info, { html, engine: await page.screenshot() });
});

test("a board is as before once the graphics card is back, from each side", async ({
  page,
}, info) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1000, height: 700 });
  await page.goto("/board/index.html?demo");
  for (const face of ["1", "2", "4"]) {
    await page.keyboard.press(face);
    await quiet(page);
    const before = await page.screenshot();
    const giveBack = await loseCard(page);
    await giveBack();
    await quiet(page);
    await expectSame(page, info, { html: before, engine: await page.screenshot() });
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
  await page.waitForTimeout(100);
  const stats = await page.evaluate(
    () => (window as unknown as { idleSeen: { cancelled: number; ranWhileLost: number } }).idleSeen,
  );
  expect(stats.cancelled).toBeGreaterThan(0);
  expect(stats.ranWhileLost).toBe(0);
  await card.evaluate(
    (lose) =>
      new Promise<void>((done) => {
        const canvas = document
          .getElementById("board")
          ?.firstElementChild?.shadowRoot?.querySelector("canvas");
        canvas?.addEventListener(
          "webglcontextrestored",
          () => {
            (window as unknown as { idleSeen: { isLost: boolean } }).idleSeen.isLost = false;
            done();
          },
          { once: true },
        );
        lose?.restoreContext();
      }),
  );
  await board.where("Home");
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
