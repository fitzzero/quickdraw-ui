// What is around a page that somebody tries: its way from the board and back, what it leaves behind, what it lets the board
// alone with, and a window that is too small for it.
import { expect, type Page, test } from "playwright/test";
import type { Ink } from "#skin/ink";
import { ink } from "#skin/inks";
import { FACES } from "./die";
import { colorsAt, expectSame } from "./pictures";
import { SHOP, Trying, WINDOWS } from "./trying";
import { quiet, stretch } from "./waits";

test.use({ contextOptions: { reducedMotion: "reduce" }, viewport: WINDOWS.desk });

/** The page only moves on its way when a test says so. However slow a machine is, it sees each step then. */
async function hold(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const { animate } = Element.prototype;
    const all: Animation[] = [];
    Element.prototype.animate = function (this: Element, ...how) {
      const way = animate.apply(this, how);
      way.pause();
      all.push(way);
      return way;
    };
    Object.assign(window, { ways: all });
  });
}
interface Held {
  readonly ways: Animation[];
}
/** It's on its way for so many milliseconds now. Says where one sees it. */
async function onWay(page: Page, time: number): Promise<readonly number[]> {
  await expect(page.locator(".over .frame")).toHaveCSS("pointer-events", "none");
  return page.locator(".over .frame").evaluate((frame, now) => {
    for (const way of (window as unknown as Held).ways) {
      way.currentTime = now;
    }
    const { x, y, width } = frame.getBoundingClientRect();
    return [x, y, width].map(Math.round);
  }, time);
}
/** It has arrived. */
const arrive = (page: Page): Promise<void> =>
  page.evaluate(() => {
    for (const way of (window as unknown as Held).ways.splice(0)) {
      way.finish();
    }
  });
const rounded = ({ x, y, wide }: Rect): readonly number[] => [x, y, wide].map(Math.round);
type Rect = Awaited<ReturnType<Trying["board"]["where"]>>;

test.describe("with motion", () => {
  test.use({ contextOptions: { reducedMotion: "no-preference" } });

  test("the page grows out of its place on the board, and goes back to the one that it has there", async ({
    page,
  }) => {
    await hold(page);
    const trying = await Trying.board(page);
    const { board } = trying;
    const from = await board.where("Shop");
    const frame = page.locator(".over .frame");
    await board.choose("Try");
    await board.press([from.x + 50, from.y + 50]);
    // Until it has arrived, nobody can press anything in it by mistake.
    expect(await onWay(page, 0)).toEqual(rounded(from));
    expect(await onWay(page, 249.99)).toEqual([445, 0, 390]);
    await arrive(page);
    await trying.isThere();
    await expect(frame).toHaveCSS("pointer-events", "auto");
    await trying.button("Bag").click();
    await trying.back.click();
    expect(await onWay(page, 0)).toEqual([445, 0, 390]);
    expect(await onWay(page, 249.99)).toEqual(rounded(await board.where("Bag")));
    await arrive(page);
    await trying.isBack();
  });

  test("from the side, it lies there as it does on the board, and the board stays turned", async ({
    page,
  }) => {
    await hold(page);
    // All of this page fits into the window. So it's the same one there, from its upper to its lower edge.
    const text = SHOP.replace("Shop: screen, 390 x 844", "Shop: screen, 390 x 700");
    const trying = await Trying.board(page, { text });
    const { board } = trying;
    const frame = page.locator(".over .frame");
    /** How far it's away from there at most, with any of its edges. */
    const isAwayFrom = async (rect: Rect, time: number): Promise<number> => {
      await onWay(page, time);
      const { x = 0, y = 0, width = 0, height = 0 } = (await frame.boundingBox()) ?? {};
      return Math.max(
        ...[x - rect.x, y - rect.y, width - rect.wide, height - rect.high].map(Math.abs),
      );
    };
    for (const face of FACES) {
      await page.keyboard.press(String(face));
      await quiet(page);
      const from = await board.where("Shop");
      await trying.board.choose("Try");
      await board.press(await board.spot("Shop"));
      expect(await isAwayFrom(from, 0)).toBeLessThan(0.5);
      await arrive(page);
      await trying.isThere();
      await expect(frame).toHaveCSS("transform", "none");
      await trying.back.click();
      expect(await isAwayFrom(from, 249.99)).toBeLessThan(0.5);
      await arrive(page);
      await trying.isBack();
      expect(await board.where("Shop")).toEqual(from);
      await expect(board.button("3D")).toHaveAttribute("aria-pressed", "true");
    }
  });

  test("whoever goes back while it still grows sees it turn round", async ({ page }) => {
    const trying = await Trying.board(page);
    const { board } = trying;
    await board.choose("Try");
    await board.press(await board.spot("Shop"));
    await page.keyboard.press("Escape");
    await trying.isBack();
    await trying.start();
    await expect(trying.button("Bag")).toBeVisible();
  });
});

test("board and page never have a place on the graphics card at the same time", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const all: WebGL2RenderingContext[] = [];
    const { getContext } = HTMLCanvasElement.prototype;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...how: unknown[]) {
      const context: unknown = Reflect.apply(getContext, this, how);
      if (context instanceof WebGL2RenderingContext && !all.includes(context)) {
        all.push(context);
      }
      return context;
    } as typeof getContext;
    Object.assign(window, { cards: () => all.filter((one) => !one.isContextLost()).length });
  });
  const cards = (): Promise<number> =>
    page.evaluate(() => (window as unknown as { cards: () => number }).cards());
  const trying = await Trying.board(page);
  expect(await cards()).toBe(1);
  await trying.start();
  // The engine draws the page by now, and nobody sees a difference.
  await expect(page.locator(".over canvas")).toBeVisible();
  expect(await cards()).toBe(1);
  await trying.back.click();
  await trying.isBack();
  expect(await cards()).toBe(1);
  // The board draws again as before.
  const rect = await trying.board.where("Shop");
  const picture = await page.screenshot({
    clip: { x: rect.x, y: rect.y, width: rect.wide, height: 60 },
  });
  expect(picture.byteLength).toBeGreaterThan(1500);
});

test("when a browser refuses the board its place on the graphics card, another canvas takes over", async ({
  page,
}, info) => {
  // Firefox does that on a busy machine. It says so once, and then never again.
  await page.addInitScript(() => {
    const { getExtension } = WebGL2RenderingContext.prototype;
    WebGL2RenderingContext.prototype.getExtension = function (
      this: WebGL2RenderingContext,
      name: string,
    ) {
      const found: unknown = Reflect.apply(getExtension, this, [name]);
      if (name === "WEBGL_lose_context" && found) {
        const says = new Event("webglcontextcreationerror");
        Object.assign(found, { restoreContext: () => this.canvas.dispatchEvent(says) });
      }
      return found;
    } as typeof getExtension;
  });
  const trying = await Trying.board(page);
  const { board } = trying;
  await quiet(page);
  const before = await page.screenshot();
  for (let turn = 0; turn < 2; turn++) {
    await trying.start();
    await trying.back.click();
    await trying.isBack();
    // The first one is still there for the hands, and never a third.
    await expect(page.locator(".board > canvas")).toHaveCount(2);
    await quiet(page);
    await expectSame(page, info, { html: before, engine: await page.screenshot() });
  }
  await board.press(await board.spot("Shop.Search"));
  await expect(board.bar("Selected")).toBeVisible();
});

test("nothing of the page is left behind: no element, and nobody who listens", async ({ page }) => {
  await page.addInitScript(watchListeners);
  const trying = await Trying.board(page);
  await trying.board.choose("Try");
  const [html, listeners] = [await htmlOf(page), await listenersOf(page)];
  for (let turn = 0; turn < 2; turn++) {
    await trying.start();
    await trying.button("Buy").first().click();
    await trying.button("No").click();
    await trying.button("Bag").click();
    expect(await listenersOf(page)).toBeGreaterThan(listeners);
    await trying.back.click();
    await trying.isBack();
    await trying.board.choose("Try");
    expect(await htmlOf(page)).toEqual(html);
    expect([1, 2]).toContain(await page.locator(".board > canvas").count());
    expect(await listenersOf(page)).toBe(listeners);
  }
});

test("what somebody pastes into a field isn't for the board", async ({ page, browserName }) => {
  test.skip(browserName === "webkit", "Its test windows have no clipboard for keys");
  const trying = await Trying.board(page);
  const { board } = trying;
  const { text } = await board.kept();
  await board.press(await board.spot("Bag", 0.5, 0.9));
  await page.keyboard.press("ControlOrMeta+c");
  await trying.start();
  const field = page.getByRole("textbox", { name: "Search the shelves" });
  await field.click();
  await page.keyboard.press("ControlOrMeta+v");
  await expect(field).not.toHaveValue("");
  // Without a field, a key does nothing at all. Neither does a letter choose a tool.
  await trying.button("Sort them").focus();
  await page.keyboard.press("ControlOrMeta+v");
  await page.keyboard.press("p");
  await page.keyboard.press("Delete");
  await trying.back.click();
  await trying.isBack();
  expect((await board.kept()).text).toBe(text);
});

test("it begins with what one looks at on the board, and another look is one press away", async ({
  page,
}) => {
  const trying = await Trying.board(page);
  const { board } = trying;
  const empty = page.getByText("Nothing on the shelves.");
  await board.press(await board.spot("Shop.Goods: empty"));
  await trying.start();
  await expect(empty).toBeVisible();
  await trying.show("filled");
  await expect(empty).toBeHidden();
  await expect(trying.button("filled")).toHaveAttribute("aria-pressed", "true");
  await trying.show("Sure");
  await expect(page.getByRole("dialog", { name: "Put it into the bag?" })).toBeVisible();
  // A press on the page closes the list, and the first Escape the dialog.
  await trying.button("No").click();
  await expect(trying.button("empty")).toBeHidden();
  // An arrow never changes a state, and neither does all of this on the board.
  await trying.button("Bag").click();
  await trying.button("Back to the shop").click();
  await expect(empty).toBeHidden();
  await trying.back.click();
  await trying.isBack();
  await trying.start();
  await expect(empty).toBeVisible();
});

test("of two fields that are the same part, only the one is wrong that one has chosen", async ({
  page,
}) => {
  const text = `Join: screen, 390 x 844
  Post: same as Mail
  Post mistake: text "No post gets there", for Post, only in wrong
  Reply: same as Mail
  Reply mistake: text "Nobody can answer that", for Reply, only in wrong

Mail: field "you@example.com", takes email
`;
  const trying = await Trying.board(page, {
    text,
    places: { Join: [0, 0], Mail: [600, 0] },
  });
  const { board } = trying;
  const [post, reply] = [
    page.getByText("No post gets there"),
    page.getByText("Nobody can answer that"),
  ];
  await board.press(await board.spot("Join.Post: wrong"));
  await trying.start("Join");
  await expect(post).toBeVisible();
  await expect(reply).toBeHidden();
  await trying.button("What else there is to see").click();
  await page.getByRole("group", { name: "Reply" }).getByRole("button", { name: "wrong" }).click();
  await expect(reply).toBeVisible();
  await expect(post).toBeVisible();
});

test("when somebody deletes the page, one is back at the board and reads why", async ({ page }) => {
  const trying = await Trying.open(page);
  await trying.draw({ do: "remove", box: "Shop" });
  await expect(page.getByText('"Shop" was deleted by someone else.')).toBeVisible();
  await trying.isBack();
});

test("beside a page, and on a part of the back end, one reads what to press", async ({ page }) => {
  const trying = await Trying.board(page);
  const { board } = trying;
  // The board only says it for 3.2 seconds.
  await stretch(page, 3200, 3200);
  await board.choose("Try");
  for (const at of [[640, 790], await board.spot("Orders")] as const) {
    await board.press(at);
    await expect(page.getByText("Press on a page to try it.")).toBeVisible();
    await expect(page.locator(".over")).toHaveCount(0);
    await board.expectTool("Try");
  }
  // With the keyboard, it's the page of whatever is selected.
  await page.keyboard.press("Escape");
  await board.press(await board.spot("Shop.Search"));
  await page.keyboard.press("g");
  await page.keyboard.press("Enter");
  await trying.isThere();
  await expect(trying.button("Bag")).toBeVisible();
});

test("the page is drawn in the ink of the board, also when that is another one by then", async ({
  page,
}) => {
  const trying = await Trying.board(page);
  const inks = page.getByRole("group", { name: "Ink" });
  await trying.board.button("Menu").click();
  await inks.getByRole("button", { name: "violet", exact: true }).click();
  await page.keyboard.press("Escape");
  await trying.start();
  await expect(page.locator(".over canvas")).toBeVisible();
  /** Beside the page there is the same ground as on the board, but nothing on it. */
  const beside = async (): Promise<string | undefined> =>
    (await colorsAt(page, await page.screenshot(), [[60, 200]]))[0];
  const groundOf = (side: Ink["day"]): string =>
    `#${(side.board.fill >>> 8).toString(16).padStart(6, "0")}`;
  expect(await beside()).toBe(groundOf(ink("violet").day));
  await page.emulateMedia({ colorScheme: "dark" });
  await expect.poll(beside).toBe(groundOf(ink("violet").night));
  await page.evaluate((green) => {
    (window as unknown as { board: { setInk: (one: Ink) => void } }).board.setInk(green);
  }, ink("green"));
  await expect.poll(beside).toBe(groundOf(ink("green").night));
  await expect(trying.button("Bag")).toBeVisible();
  await trying.back.click();
  await trying.isBack();
});

test("the page is in the light that the app says, and so is what stands around it", async ({
  page,
}) => {
  const trying = await Trying.board(page);
  const turn = (light?: "day" | "night"): Promise<void> =>
    page.evaluate((to) => {
      const own = window as unknown as { board: { setLight: (light?: "day" | "night") => void } };
      own.board.setLight(to);
    }, light);
  const css = (color = 0): string => `#${(color >>> 8).toString(16).padStart(6, "0")}`;
  const { x = 0, y = 0 } = (await page.locator("#board").boundingBox()) ?? {};
  /** Beside the page, in it, the ground of the small button at its edge, and what a browser draws by itself. */
  const seen = async (): Promise<readonly (string | undefined)[]> => {
    const at = (await trying.main.boundingBox()) ?? { x, y };
    const picture = await page.screenshot();
    const colors = await colorsAt(page, picture, [
      [60, 200],
      [Math.floor(at.x) + 4, Math.floor(at.y) + 200],
    ]);
    const around = await trying.back.evaluate((button) => {
      const own = getComputedStyle(button);
      return [own.getPropertyValue("--raised"), own.colorScheme];
    });
    return [...colors, ...around];
  };
  const wanted = (side: "day" | "night", scheme: string): readonly string[] => {
    const { board, depths } = ink("bone")[side];
    const raised = `${css(depths[side === "night" ? 1 : 0])}ff`;
    return [css(board.fill), css(depths[0]), raised, scheme];
  };
  // The device says the opposite each time.
  await page.emulateMedia({ colorScheme: "light" });
  await turn("night");
  await trying.start();
  await expect(page.locator(".over canvas")).toBeVisible();
  await expect.poll(seen).toEqual(wanted("night", "dark"));
  await page.emulateMedia({ colorScheme: "dark" });
  await turn("day");
  await expect.poll(seen).toEqual(wanted("day", "light"));
  // Without one, it goes with the device, as always.
  await turn();
  await expect.poll(seen).toEqual(wanted("night", "normal"));
  await trying.back.click();
  await trying.isBack();
});

test("when the app closes the board meanwhile, nothing stays either", async ({ page }) => {
  const trying = await Trying.open(page);
  expect(await page.evaluate(() => history.state !== null)).toBe(true);
  await page.evaluate(() => {
    (window as unknown as { board: { close: () => void } }).board.close();
  });
  await expect(page.locator("#board > *")).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => history.state as unknown)).toBeNull();
  expect(trying.board.errors).toEqual([]);
});

test("whoever goes back and tries a page again in the same moment still has the browser's button", async ({
  page,
}) => {
  const trying = await Trying.board(page);
  await trying.board.press(await trying.board.spot("Shop.Search"));
  await trying.start();
  // The browser takes our own step back a little later than all of this, and only then is there a new entry to go back from.
  // Whoever presses its button before that goes back twice, and leaves the page. This one hears of it after the board does.
  const heard = await page.evaluateHandle(() => ({
    step: new Promise((then) => {
      window.addEventListener("popstate", then, { once: true });
    }),
  }));
  await page.evaluate(
    async (keys) => {
      for (const key of keys) {
        let at = document.activeElement ?? document.body;
        for (let next = at; next; next = next.shadowRoot?.activeElement as Element) {
          at = next;
        }
        const how = { key, bubbles: true, composed: true, cancelable: true };
        at.dispatchEvent(new KeyboardEvent("keydown", how));
        await Promise.resolve();
      }
    },
    ["Escape", "g", "Enter"],
  );
  await heard.evaluate(async (all) => {
    await all.step;
  });
  expect(await page.evaluate(() => history.state as unknown)).toEqual({ "quickdraw-over": true });
  await expect(page.locator(".over")).toHaveCount(1);
  await trying.isThere();
  await page.goBack();
  await trying.isBack();
  expect(await page.evaluate(() => history.state as unknown)).toBeNull();
});

test("whoever loads the app anew meanwhile is at the board, and gets no second step back", async ({
  page,
}) => {
  const trying = await Trying.open(page);
  const steps = (): Promise<number> => page.evaluate(() => history.length);
  const before = await steps();
  await page.reload();
  await trying.isBack();
  await trying.start();
  expect(await steps()).toBe(before);
  await page.goBack();
  await trying.isBack();
});

test("without a board, only keys that do something on the page stay with it", async ({ page }) => {
  await page.goto("/tried/index.html?empty");
  await page.evaluate((text) => {
    const heard: string[] = [];
    window.addEventListener("keydown", (event) => {
      heard.push(`${event.key}:${String(event.defaultPrevented)}`);
    });
    const { tried } = window as unknown as {
      tried: { open: (drawn: string, name: string, how: object) => void };
    };
    tried.open(text, "Shop", { onLeave: undefined });
    Object.assign(window, { heard: () => heard.splice(0) });
  }, SHOP);
  const heard = (): Promise<readonly string[]> =>
    page.evaluate(() => (window as unknown as { heard: () => string[] }).heard());
  await page.keyboard.press("k");
  await page.keyboard.press("Escape");
  expect(await heard()).toEqual(["k:false", "Escape:false"]);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press("?");
  await page.keyboard.press("Escape");
  expect(await heard()).toEqual(["?:false", "Escape:false"]);
  await page.getByRole("textbox", { name: "Search the shelves" }).click();
  await page.keyboard.press("k");
  await page.keyboard.press("Escape");
  expect(await heard()).toEqual(["Escape:false"]);
  await page.getByRole("button", { name: "Buy" }).first().click();
  await expect(page.getByRole("dialog", { name: "Put it into the bag?" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  expect(await heard()).toEqual([]);
  await page.keyboard.press("Escape");
  expect(await heard()).toEqual(["Escape:false"]);
  await page.getByRole("button", { name: "What else there is to see" }).click();
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press("Escape");
  expect(await heard()).toEqual([]);
  await page.keyboard.press("Escape");
  expect(await heard()).toEqual(["Escape:false"]);
});

/** Counts who listens to the window, to the document, and to what the browser says about the screen. */
function watchListeners(): void {
  let count = 0;
  const { addEventListener, removeEventListener } = EventTarget.prototype;
  const known = new Map<unknown, Map<string, Set<unknown>>>();
  const isOutside = (target: unknown): boolean =>
    target === undefined ||
    [window, document, document.fonts, visualViewport].includes(target as typeof window) ||
    target instanceof MediaQueryList;
  const listOf = (target: unknown, name: string): Set<unknown> => {
    const names = known.get(target ?? window) ?? new Map<string, Set<unknown>>();
    known.set(target ?? window, names);
    const list = names.get(name) ?? new Set();
    names.set(name, list);
    return list;
  };
  EventTarget.prototype.addEventListener = function (this: EventTarget, name, then, how) {
    const list = listOf(this, name);
    if (isOutside(this) && then && !list.has(then)) {
      const forget = (): void => {
        count -= list.delete(then) ? 1 : 0;
      };
      list.add(then);
      count += 1;
      if (typeof how === "object" && how.signal) {
        addEventListener.call(how.signal, "abort", forget, { once: true });
      }
    }
    addEventListener.call(this, name, then, how);
  };
  EventTarget.prototype.removeEventListener = function (this: EventTarget, name, then, how) {
    count -= isOutside(this) && listOf(this, name).delete(then) ? 1 : 0;
    removeEventListener.call(this, name, then, how);
  };
  Object.assign(window, { listeners: () => count });
}
const listenersOf = (page: Page): Promise<number> =>
  page.evaluate(() => (window as unknown as { listeners: () => number }).listeners());
/** All elements of the page and of the board, without the board's own canvases. */
const htmlOf = (page: Page): Promise<readonly string[]> =>
  page.evaluate(() => {
    const root = document.querySelector("#board")?.firstElementChild?.shadowRoot;
    const copy = root?.querySelector(".board")?.cloneNode(true) as Element | undefined;
    for (const canvas of copy?.querySelectorAll(":scope > canvas") ?? []) {
      canvas.remove();
    }
    const rest = [...(root?.children ?? [])]
      .map((one) => (one.classList.contains("board") && copy ? copy.outerHTML : one.outerHTML))
      .join("");
    return `${document.documentElement.outerHTML}\n${rest}`.split("<");
  });
