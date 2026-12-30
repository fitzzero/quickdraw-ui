// A page that a build wrote is there before its code. Whatever somebody sees on it stays when that comes, and so does all
// that they have done there meanwhile.
import { build } from "esbuild";
import { expect, type Locator, type Page, test } from "playwright/test";
import type { PagePlace } from "#web/place";
import type { App } from "./ahead-app";
import { expectSame } from "./pictures";
import { stops } from "./waits";

type Shown = Window & { app: App; letGo: () => void; seen: string[] };
type How = Parameters<App["play"]>[0];
type State = Parameters<App["set"]>[0];

let code = "";
test.beforeAll(async () => {
  const { outputFiles } = await build({
    ...{ bundle: true, format: "iife", target: "es2022", write: false },
    entryPoints: ["browser/ahead-app.ts"],
  });
  code = outputFiles[0]?.text ?? "";
});
test.use({ viewport: { width: 390, height: 600 } });
test.beforeEach(({ page }) => {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
});

/** The page of a build, with its pictures, and none of our code runs yet. */
async function open(page: Page, state: State = {}): Promise<void> {
  await page.goto("/tried/index.html?empty");
  await page.setContent(
    `<!doctype html><style>body{margin:0}</style><div id="app" style="width:390px;height:600px"></div>`,
  );
  await page.addScriptTag({ content: code });
  await page.evaluate(() => {
    // Whatever a test runs in a page counts as a press there. So here, only real ones do.
    const activation = { hasBeenActive: false, isActive: false };
    Object.defineProperty(navigator, "userActivation", { value: activation, configurable: true });
    for (const name of ["pointerdown", "keydown"]) {
      window.addEventListener(name, () => (activation.hasBeenActive = true), { capture: true });
    }
  });
  await page.evaluate((more) => (window as unknown as Shown).app.write(more), state);
  await expect
    .poll(() => page.locator("img").evaluate((one) => (one as HTMLImageElement).naturalWidth))
    .toBe(48);
}
const play = (page: Page, how: How): Promise<void> =>
  page.evaluate((all) => (window as unknown as Shown).app.play(all), how);
const set = (page: Page, more: State): Promise<void> =>
  page.evaluate((to) => (window as unknown as Shown).app.set(to), more);
const now = (page: Page): ReturnType<Page["evaluate"]> =>
  page.evaluate(() => (window as unknown as Shown).app.now());
const frames = (page: Page, count = 5): Promise<void> =>
  page.evaluate(async (all) => {
    for (let left = all; left > 0; left--) {
      await new Promise((then) => {
        requestAnimationFrame(() => setTimeout(then));
      });
    }
  }, count);
const lamps = (page: Page): Locator => page.getByRole("group", { name: "Lamps", exact: true });
const scrolled = (page: Page): Promise<number> => lamps(page).evaluate((view) => view.scrollTop);
const find = (page: Page): Locator => page.getByRole("textbox", { name: "Find a lamp" });
/** The logo, and a bit of what is around it. */
const HEAD = { x: 0, y: 0, width: 100, height: 80 };
const head = (page: Page): Promise<Buffer> => page.screenshot({ clip: HEAD });
/** From now on, nobody gets a picture unpacked before `letGo`. A slow phone needs a while for that, too. */
const hold = (page: Page): Promise<void> =>
  page.evaluate(() => {
    const { prototype } = HTMLImageElement;
    const { decode } = prototype;
    const gate = new Promise<void>((then) => {
      Object.assign(window, { letGo: then });
    });
    prototype.decode = function later(this: HTMLImageElement) {
      return gate.then(() => decode.call(this));
    };
  });
async function letGo(page: Page, isPlain: boolean): Promise<void> {
  await page.evaluate(() => (window as unknown as Shown).letGo());
  await expect(page.locator("[data-picture=there]")).toHaveCount(1);
  await expect(page.locator("canvas")).toBeVisible({ visible: !isPlain });
}

for (const isPlain of [false, true]) {
  const who = isPlain ? "browser" : "engine";
  test(`a picture that is there already never goes (drawn by the ${who})`, async ({
    page,
  }, info) => {
    await open(page);
    const before = await head(page);
    const same = async (): Promise<void> =>
      expectSame(page, info, { html: before, engine: await head(page) });
    await hold(page);
    await page.evaluate(() => {
      // Who shows it in each picture of the screen.
      const seen: string[] = [];
      Object.assign(window, { seen });
      const look = (): void => {
        const image = document.querySelector("img") as HTMLElement;
        const canvas = document.querySelector("canvas");
        const isOurs = canvas !== null && !canvas.hidden;
        const isThere = image.closest("[data-picture=there]") !== null;
        const isShown = isOurs ? isThere : getComputedStyle(image).opacity === "1";
        seen.push(`${isOurs ? "engine" : "browser"}: ${isShown}`);
        requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    });
    await play(page, { isPlain });
    await same();
    await frames(page, 20);
    await same();
    // The next page has the same one.
    await set(page, { page: "Other" });
    await frames(page, 1);
    await same();
    await frames(page);
    await same();
    await letGo(page, isPlain);
    await same();
    await set(page, { page: "Home" });
    await frames(page, 1);
    await same();
    await frames(page);
    const seen = await page.evaluate(() => (window as unknown as Shown).seen);
    expect([...new Set(seen)]).toEqual(["browser: true", ...(isPlain ? [] : ["engine: true"])]);
  });

  test(`nothing stands behind a picture that one sees through (drawn by the ${who})`, async ({
    page,
  }, info) => {
    const behind = (): Promise<string> =>
      page.locator("[data-letter]").evaluate((box) => getComputedStyle(box, "::before").content);
    await open(page, { isRing: true });
    // As long as there is no code, nobody can say that the picture has come. So its letter still stands there.
    expect(await behind()).not.toBe("none");
    await hold(page);
    await play(page, { isPlain });
    await frames(page);
    expect(await behind()).toBe("none");
    const shown = await head(page);
    // The next page has the same one.
    await set(page, { page: "Other" });
    await frames(page);
    const other = await head(page);
    await letGo(page, isPlain);
    await frames(page);
    const there = await head(page);
    await expectSame(page, info, { html: shown, engine: there });
    await expectSame(page, info, { html: other, engine: there });
  });
}

/** Somebody was a thousand pixels down. */
const PLACE: PagePlace = {
  views: [{ box: ["Home.Lamps"], by: 1000, sees: [] }],
};
async function placeAt(page: Page, by: number): Promise<PagePlace> {
  await lamps(page).evaluate((view, top) => {
    view.scrollTop = top;
  }, by);
  await frames(page);
  return page.evaluate(() => (window as unknown as Shown).app.place());
}

test("a page begins where somebody was, and its state begins once", async ({ page }) => {
  await open(page);
  await play(page, {});
  const at = await placeAt(page, 1234);
  await open(page);
  await play(page, { at });
  expect(await scrolled(page)).toBe(1234);
  await frames(page);
  expect(await scrolled(page)).toBe(1234);
  expect(await page.evaluate(() => (window as unknown as Shown).app.begun)).toBe(1);
});

test("one also gets there when the rows come later", async ({ page }) => {
  await open(page);
  await play(page, {});
  const at = await placeAt(page, 1234);
  await open(page, { lamps: undefined });
  await play(page, { at });
  await frames(page);
  await set(page, { lamps: Array.from({ length: 100 }, (_, id) => id) });
  await frames(page);
  expect(await scrolled(page)).toBe(1234);
});

test("what the page has scrolled by itself is no hand", async ({ page }) => {
  await open(page);
  await play(page, {});
  const at = await placeAt(page, 1234);
  for (const [says, wanted] of [
    [true, 1234],
    [false, 700],
  ] as const) {
    await open(page);
    await lamps(page).evaluate((view, isSaid) => {
      view.scrollTop = 700;
      if (isSaid) {
        view.dataset["scrolled"] = `${view.scrollTop}`;
      }
    }, says);
    await frames(page);
    await play(page, { at });
    await frames(page);
    expect(await scrolled(page)).toBe(wanted);
  }
});

test("whoever goes back to the very top before the code came stays there", async ({ page }) => {
  await open(page);
  await lamps(page).evaluate((view) => {
    view.scrollTop = 300;
    view.dataset["scrolled"] = `${view.scrollTop}`;
  });
  await frames(page);
  await lamps(page).hover();
  await page.mouse.wheel(0, -1000);
  await expect.poll(() => scrolled(page)).toBe(0);
  await play(page, { at: PLACE });
  await frames(page, 10);
  expect(await scrolled(page)).toBe(0);
});

for (const [name, kept] of [
  ["with a kept place", PLACE],
  ["without one", undefined],
] as const) {
  test(`whoever has done something before the code came stays where they are, ${name}`, async ({
    page,
  }) => {
    const isKept = kept !== undefined;
    const begin = async (does: () => Promise<unknown>): Promise<void> => {
      await open(page);
      await does();
      await frames(page);
      const before = await scrolled(page);
      await play(page, { at: kept });
      await frames(page, 10);
      expect(await scrolled(page)).toBe(before);
    };
    await begin(async () => {
      await lamps(page).hover();
      await page.mouse.wheel(0, 300);
      await expect.poll(() => scrolled(page)).toBeGreaterThan(200);
      // Safari glides there.
      await stops(lamps(page));
    });
    await begin(() => find(page).pressSequentially("Red"));
    await expect(find(page)).toBeFocused();
    await expect(find(page)).toHaveValue("Red");
    // Code has heard of it. Otherwise the next change would take it back.
    expect(await now(page)).toMatchObject({ draft: "Red" });
    await page.keyboard.type(" lamp");
    await set(page, { isAsking: false });
    await frames(page);
    await expect(find(page)).toHaveValue("Red lamp");
    await begin(() => page.getByRole("heading", { name: "The lamp shop" }).click());
    // And whoever has done nothing gets there, or stays at the beginning.
    await page.goto("about:blank");
    await open(page);
    await play(page, { at: kept });
    expect(await scrolled(page)).toBe(isKept ? 1000 : 0);
  });
}

test("whatever somebody has chosen before the code came, code hears as well", async ({ page }) => {
  const kind = page.getByRole("combobox", { name: "Any kind" });
  const shown = kind.locator("option:checked");
  await open(page);
  // A build writes all that there is to choose from, however much that is.
  await expect(kind.locator("option")).toHaveCount(16);
  await kind.selectOption("Lava");
  await play(page, {});
  await expect.poll(() => now(page)).toMatchObject({ kind: "Lava" });
  // The next change doesn't take it back.
  await set(page, { isAsking: false, draft: "Red" });
  await expect(find(page)).toHaveValue("Red");
  await expect(shown).toHaveText("Lava");
  // What the build has chosen itself is no news.
  await open(page, { kind: "Tent" });
  await play(page, {});
  await frames(page, 10);
  expect(await now(page)).toMatchObject({ kind: "Tent" });
  await expect(shown).toHaveText("Tent");
});

test("a dialog that somebody opens right after the code came stays open", async ({ page }) => {
  await open(page);
  await play(page, { at: PLACE });
  await page.getByRole("button", { name: "Ask us" }).click();
  await frames(page, 10);
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("button", { name: "Yes" })).toBeFocused();
});

test("a page of another version or drawing goes with its sheets, and is written anew", async ({
  page,
}) => {
  /** All that the page says, its sheets, and where its boxes are. */
  const seen = async (): Promise<unknown> => {
    // On a page that runs, most of a long list only comes a moment after the page.
    await expect(page.locator("#app option")).toHaveCount(16);
    return page.evaluate(() => {
      const boxes = [...document.querySelectorAll("#app > .b0, #app > .b0 *")];
      return {
        sheets: [...document.querySelectorAll("style[data-qd]")].map((one) => one.textContent),
        says: boxes.map((one) => `${one.className} ${one.textContent}`),
        places: boxes.map((one) => JSON.stringify(one.getBoundingClientRect())),
      };
    });
  };
  await open(page);
  const made = await page.locator("#app > .b0").getAttribute("data-made");
  const [version = "", drawing = ""] = made?.split("-") ?? [];
  // Nothing of it is left. So the code writes this one, and with sizes for the letters that somebody has right now.
  await page.evaluate(() => {
    document.getElementById("app")?.replaceChildren();
    document.querySelectorAll("style[data-qd]").forEach((one) => one.remove());
  });
  await play(page, { isPlain: true });
  const right = await seen();
  // Before 0.3, a page didn't say who has made it.
  for (const other of [`${version}-0`, `0.2.9-${drawing}`, undefined]) {
    await open(page);
    await page.evaluate((mark) => {
      const there = document.querySelector("#app > .b0") as HTMLElement;
      there.removeAttribute("data-made");
      if (mark !== undefined) {
        there.setAttribute("data-made", mark);
      }
      (there.querySelector("h1") as HTMLElement).textContent = "Lamps and more";
      for (const sheet of document.querySelectorAll("style[data-qd]")) {
        sheet.textContent = `${sheet.textContent}.qd .b0{padding:40px}`;
      }
    }, other);
    expect(await seen()).not.toEqual(right);
    await play(page, { isPlain: true });
    expect(await seen(), other).toEqual(right);
  }
});

test("a page that was closed goes on when its code comes once more", async ({ page }) => {
  await open(page);
  // Nobody has written this one before, so its code does.
  await page.evaluate(() => document.getElementById("app")?.replaceChildren());
  await play(page, {});
  await lamps(page).evaluate((view) => {
    view.dataset["mine"] = "yes";
  });
  await placeAt(page, 700);
  await page.evaluate(() => (window as unknown as Shown).app.close());
  await play(page, {});
  await frames(page);
  await expect(lamps(page)).toHaveAttribute("data-mine", "yes");
  expect(await scrolled(page)).toBe(700);
});
