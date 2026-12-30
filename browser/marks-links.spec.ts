// A link in a text: where it leads and what it calls, for each hand and key, and that nothing else in its text or its row hears of
// that. It's the browser's own `<a>`, whoever draws the page.
import { expect, type Locator, type Page, test } from "playwright/test";
import type { App, How, State } from "./marks-links-app";
import { photoOf } from "./pictures";
import { runApp } from "./run-app";
import { nothingFor, quiet } from "./waits";

type Shown = Window & { app: App };
const [WIDE, HIGH] = [400, 640];
test.use({ viewport: { width: WIDE, height: HIGH } });
test.beforeEach(async ({ page }) => {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
  await runApp(page, "marks-links-app.ts", [WIDE, HIGH], true);
});
test.afterEach(async ({ page }) => {
  expect(await page.evaluate(() => (window as unknown as Shown).app.said)).toEqual([]);
});

async function play(page: Page, how: How = {}): Promise<void> {
  await page.evaluate((to) => (window as unknown as Shown).app.play(to), how);
  if (!how.isPlain) {
    await expect(page.locator("canvas")).toBeVisible();
  }
  await quiet(page);
}
const set = (page: Page, change: Partial<State>): Promise<void> =>
  page.evaluate((to) => (window as unknown as Shown).app.set(to), change);
/** What code has heard, and where the app has gone by itself. */
const heard = (page: Page): Promise<readonly string[]> =>
  page.evaluate(() => (window as unknown as Shown).app.heard);
const linkTo = (page: Page, name: string): Locator => page.getByRole("link", { name, exact: true });

/** Whoever draws the page, it does the same. */
function always(name: string, use: (page: Page, how: How) => Promise<void>): void {
  for (const isPlain of [false, true]) {
    test(`${name} (drawn by the ${isPlain ? "browser" : "engine"})`, async ({ page }) => {
      await use(page, { isPlain });
    });
  }
}

always("a link leads on as an arrow does, and back to where one was", async (page, how) => {
  await play(page, how);
  const plan = linkTo(page, "the plan");
  await plan.click();
  await expect(page.getByRole("heading", { name: "The plan" })).toBeFocused();
  expect(await heard(page)).toEqual(["go /plans/8"]);
  await page.evaluate(() => history.back());
  await expect(plan).toBeFocused();
  // Enter does the same, and nobody has to have pressed anything before.
  await plan.press("Enter");
  await expect(page.getByRole("heading", { name: "The plan" })).toBeVisible();
  expect(await heard(page)).toEqual(["go /plans/8", "go /plans/8"]);
  // Something else that stands out can stand before it.
  await page.evaluate(() => {
    const { app } = window as unknown as Shown;
    const { words, bold, code, link } = app.make;
    history.back();
    app.set({ note: words(bold("New:"), " ", code("7"), " is ", bold(link("here", "/plans/7"))) });
  });
  await linkTo(page, "here").press("Enter");
  await expect(page.getByRole("heading", { name: "The plan" })).toBeFocused();
  await page.evaluate(() => history.back());
  await expect(linkTo(page, "here")).toBeFocused();
});

test("with Ctrl or the middle button, it opens beside the page, and the app hears nothing", async ({
  page,
}) => {
  await play(page);
  for (const how of [{ modifiers: ["ControlOrMeta" as const] }, { button: "middle" as const }]) {
    const opened = page.context().waitForEvent("page");
    await linkTo(page, "the plan").click(how);
    const other = await opened;
    await other.waitForURL(/\/plans\/8$/, { waitUntil: "commit" });
    await other.close();
  }
  expect(await heard(page)).toEqual([]);
  await expect(page.getByRole("heading", { name: "All about the picnic" })).toBeVisible();
});

always(
  "a press calls the function that code has given last, and none that is gone",
  async (page, how) => {
    await play(page, how);
    await page.evaluate(() => {
      const { app } = window as unknown as Shown;
      const { words, link } = app.make;
      for (const name of ["old", "new"]) {
        app.set({
          note: words(
            "Gone. ",
            link("Undo", app.tell(name)),
            " or ",
            link("tell", app.tell("tell")),
          ),
        });
      }
    });
    const undo = page.getByRole("button", { name: "Undo", exact: true });
    await undo.click();
    await undo.press("Enter");
    await undo.press("Space");
    await page.getByRole("button", { name: "tell", exact: true }).click();
    expect(await heard(page)).toEqual(["new", "new", "new", "tell"]);
    // Another one comes in before it. It's still the same element, and it knows which function is its own.
    const before = await undo.elementHandle();
    await undo.focus();
    await page.evaluate(() => {
      const { app } = window as unknown as Shown;
      const { words, link, bold } = app.make;
      const [first, undone] = [link("Look", app.tell("look")), link("Undo", app.tell("third"))];
      const others = [" or ", link("tell", app.tell("tell"))];
      app.set({ note: words(first, " or ", bold("not"), ". It's gone. ", undone, ...others) });
    });
    expect(await undo.evaluate((one, other) => one === other, before)).toBe(true);
    await expect(undo).toBeFocused();
    await page.keyboard.press("Enter");
    expect((await heard(page)).slice(4)).toEqual(["third"]);
  },
);

always("in a row that one can press, a link is only itself", async (page, how) => {
  await play(page, how);
  const rows = page.getByRole("listitem").locator("> *");
  await set(page, { canPress: true });
  // With a link in it, a row is no button any more. A screen reader would find nothing in there.
  expect(await rows.evaluateAll((all) => all.map((one) => one.getAttribute("role")))).toEqual([
    "button",
    null,
    null,
  ]);
  await page.getByRole("button", { name: "asked" }).click();
  await page.getByRole("button", { name: "asked" }).press("Enter");
  expect(await heard(page)).toEqual(["asked", "asked"]);
  await page.getByText("Ada has").click({ position: { x: 5, y: 8 } });
  await rows.nth(1).press("Enter");
  expect((await heard(page)).slice(2)).toEqual(["line 3", "line 2"]);
  await linkTo(page, "the plan").click();
  expect((await heard(page)).slice(4)).toEqual(["go /plans/8"]);
});

always("a text that one can press as a whole hears nothing of a link in it", async (page, how) => {
  await play(page, how);
  await expect(page.getByRole("button", { name: "The plan" })).toBeVisible();
  await page.evaluate(() => {
    const { app } = window as unknown as Shown;
    app.set({ card: app.make.words("The plan, or ", app.make.link("ask", app.tell("ask"))) });
  });
  const ask = page.getByRole("button", { name: "ask", exact: true });
  await expect(page.getByRole("button", { name: /The plan/ })).toHaveCount(0);
  await ask.click();
  await page.getByText("The plan, or").click({ position: { x: 5, y: 8 } });
  expect(await heard(page)).toEqual(["ask", "card"]);
});

test("while a link in a row is held down, only that one looks like it", async ({ page }) => {
  await play(page, { isPlain: true });
  await set(page, { canPress: true });
  const groundOf = (name: string): Promise<string> =>
    page
      .getByRole("listitem")
      .filter({ hasText: name })
      .locator("> *")
      .evaluate((one) => getComputedStyle(one).backgroundColor);
  const before = await groundOf("Ada has");
  await page.getByRole("button", { name: "asked" }).hover();
  await page.mouse.down();
  expect(await groundOf("Ada has")).toBe(before);
  await page.mouse.up();
  await page.getByText("Ada has").hover({ position: { x: 5, y: 8 } });
  await page.mouse.down();
  expect(await groundOf("Ada has")).not.toBe(before);
  await page.mouse.up();
});

always("one gets to each link with the keys, and sees where one is", async (page, how) => {
  await play(page, how);
  // Safari goes to links with Tab only for those who have asked it to. So this asks what Tab would find.
  const stops = await page
    .locator("#app :is(a,button,input,[tabindex])")
    .evaluateAll((all: HTMLElement[]) =>
      all.filter((one) => one.tabIndex >= 0 && one.offsetParent).map((one) => one.textContent),
    );
  expect(stops).toEqual(["the picnic", "The plan", "the plan", "asked", ""]);
  for (const name of ["the picnic", "the plan", "asked"]) {
    const link = page.locator("#app a", { hasText: name });
    await page.getByRole("textbox").focus();
    await page.keyboard.press("a");
    await link.focus();
    const ring = await link.evaluate((one) => {
      const { outlineStyle, outlineWidth, outlineOffset, outlineColor } = getComputedStyle(one);
      return [outlineStyle, outlineWidth, outlineOffset, outlineColor === "rgba(0, 0, 0, 0)"];
    });
    // Around its words, and never through them.
    expect(ring).toEqual(["solid", "2px", "1px", false]);
  }
});

always("what scrolls is a stop for the keys, unless a link in it is one", async (page, how) => {
  await play(page, how);
  const view = page.locator("#app .v");
  await expect(view).toHaveAttribute("tabindex", "-1");
  await set(page, { lines: [{ id: 1, says: "Who brings the lamps?" }] });
  await expect(view).toHaveAttribute("tabindex", "0");
  await page.evaluate(() => {
    const { app } = window as unknown as Shown;
    app.set({ lines: [{ id: 1, says: app.make.marked("See [the plan](/plans/8)") }] });
  });
  await expect(view).toHaveAttribute("tabindex", "-1");
});

always("when a link goes that has the focus, that waits at its text", async (page, how) => {
  await play(page, how);
  await page.evaluate(() => {
    const { app } = window as unknown as Shown;
    const { words, bold, link } = app.make;
    const undo = (): void => {
      app.tell("undo")();
      app.set({ note: words(bold("Back"), " again") });
    };
    app.set({ note: words(bold("Gone."), " ", link("Undo", undo)) });
  });
  await page.getByRole("button", { name: "Undo" }).press("Enter");
  await expect(page.locator("#app p", { hasText: "Back again" })).toBeFocused();
  // No key does anything there by mistake, and nobody has taken that for a page that somebody translates.
  await page.keyboard.press("Enter");
  expect(await heard(page)).toEqual(["undo"]);
  await set(page, { note: "Nothing new" });
  await expect(page.locator("canvas")).toBeVisible({ visible: !how.isPlain });
});

always("whoever is at a link is never at another one all of a sudden", async (page, how) => {
  await play(page, how);
  const say = (names: readonly string[]): Promise<void> =>
    page.evaluate((all) => {
      const { app } = window as unknown as Shown;
      const { words, link } = app.make;
      const links = all.flatMap((name) => [" ", link(name, app.tell(name.replace(/ \d/, "")))]);
      app.set({ note: words("It's gone.", ...links) });
    }, names);
  await say(["Undo 3", "Empty"]);
  await page.getByRole("button", { name: "Undo 3" }).focus();
  // It says something else, and it's still the same one.
  await say(["Undo 2", "Empty"]);
  await expect(page.getByRole("button", { name: "Undo 2" })).toBeFocused();
  // What stands there now is another one. So the focus waits at the text, and Enter does nothing.
  await say(["Empty", "Undo 2"]);
  await expect(page.locator("#app p", { hasText: "It's gone." })).toBeFocused();
  await page.keyboard.press("Enter");
  expect(await heard(page)).toEqual([]);
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Empty" })).toBeFocused();
});

always("when its row goes, the focus is at the link in the next one", async (page, how) => {
  await play(page, how);
  await page.evaluate(() => {
    const { app } = window as unknown as Shown;
    const { words, link } = app.make;
    const lineOf = (id: number): State["lines"][number] => ({
      id,
      says: words(
        `Note ${id}. `,
        link(`Close ${id}`, () => close(id)),
      ),
    });
    const close = (id: number): void =>
      app.set({ lines: app.state().lines.filter((one) => one.id !== id) });
    app.set({ lines: [1, 2, 3].map(lineOf) });
  });
  await page.getByRole("button", { name: "Close 1" }).press("Enter");
  await expect(page.getByRole("button", { name: "Close 2" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Close 3" })).toBeFocused();
  expect(await page.getByRole("listitem").count()).toBe(1);
});

always(
  "while words come in bit by bit, a link keeps the focus, and an address grows",
  async (page, how) => {
    await play(page, how);
    await linkTo(page, "the plan").focus();
    const wrong = await page.evaluate(async () => {
      const { app } = window as unknown as Shown;
      const { marked } = app.make;
      const ANSWER =
        "See [the plan](/plans/8) first. It's at https://a.example/spring, and **all** of `it` is new.";
      const found: string[] = [];
      const has = document.activeElement;
      for (let end = "See [the plan](/plans/8)".length; end <= ANSWER.length; end++) {
        app.set({ lines: [{ id: 2, says: marked(ANSWER.slice(0, end)) }] });
        const text = document.querySelector("[role=listitem] a")?.parentElement;
        const made = document.createElement("p");
        made.innerHTML = (marked(ANSWER.slice(0, end)) as unknown as { html: string }).html;
        if (document.activeElement !== has || text?.innerHTML !== made.innerHTML) {
          found.push(`${text?.innerHTML} and not ${made.innerHTML}`);
        }
        await new Promise((then) => {
          requestAnimationFrame(then);
        });
      }
      return found;
    });
    expect(wrong).toEqual([]);
    await expect(linkTo(page, "https://a.example/spring")).toHaveAttribute(
      "href",
      "https://a.example/spring",
    );
  },
);

for (const look of ["still", "lively"] as const) {
  const what =
    look === "lively" ? "shows it, and lets go of it" : "costs nothing when it looks the same";
  test(`a hand on a link ${what}`, async ({ page }) => {
    await play(page, { look });
    await page.mouse.move(5, 5);
    await quiet(page);
    await page.evaluate(() => {
      const ask = window.requestAnimationFrame;
      const count = { asked: 0 };
      window.requestAnimationFrame = (step) => {
        count.asked += 1;
        return ask.call(window, step);
      };
      Object.assign(window, { count });
    });
    const before = await photoOf(page);
    await linkTo(page, "the plan").hover();
    await nothingFor(page, 100);
    expect((await photoOf(page)).equals(before)).toBe(look === "still");
    await page.mouse.move(5, 5);
    await nothingFor(page, 100);
    expect((await photoOf(page)).equals(before)).toBe(true);
    const asked = await page.evaluate(
      () => (window as unknown as { count: { asked: number } }).count.asked,
    );
    expect(asked > 0).toBe(look === "lively");
  });
}

test("however many marks somebody types, each is only looked at a few times", async ({ page }) => {
  await play(page);
  // A page that shows such a text goes through all of it. If it did so for each of its pieces, one message could stop it for minutes.
  const PIECES = 1200;
  const calls = await page.evaluate(async (many) => {
    const { app } = window as unknown as Shown;
    const count = { contains: 0, made: 0 };
    const { contains } = Node.prototype;
    Node.prototype.contains = function has(other) {
      count.contains += 1;
      return contains.call(this, other);
    };
    const inner = Object.getOwnPropertyDescriptor(Element.prototype, "innerHTML");
    const { get, set: write } = inner as Required<PropertyDescriptor>;
    Object.defineProperty(Element.prototype, "innerHTML", {
      get,
      set(html: string) {
        count.made += 1;
        write.call(this, html);
      },
    });
    const says = "**a** `b` [c](/c) ".repeat(many / 3);
    app.set({ note: app.make.marked(says), lines: [{ id: 2, says: app.make.marked(says) }] });
    for (let k = 0; k < 3; k++) {
      await new Promise((then) => {
        requestAnimationFrame(then);
      });
    }
    return count;
  }, PIECES);
  await expect(page.getByRole("link", { name: "c", exact: true })).toHaveCount(800);
  await expect(page.locator("canvas")).toBeVisible();
  expect(calls.made).toBeLessThan(10);
  expect(calls.contains / (2 * PIECES)).toBeLessThan(6);
});

test("no address runs anything, whoever has written it and however", async ({ page }) => {
  await play(page);
  const found = await page.evaluate(() => {
    const { app } = window as unknown as Shown;
    const { words, link, marked, bold } = app.make;
    let seed = 7;
    const next = (most: number): number => {
      seed = (Math.imul(seed, 1_103_515_245) + 12_345) >>> 0;
      return (seed >>> 8) % most;
    };
    const pick = (all: readonly string[]): string => all[next(all.length)] ?? "";
    const SIGNS = ["\t", "\n", "\r", " ", "\0", "\u0001", "\u001f", "\u00a0", "\ufeff", "\u2028"];
    const MORE = ["%0a", "&#10;", "&Tab;", "/", "\\", ":", "//", "https:", "?", "#"];
    const NAMES = ["javascript", "data", "vbscript", "https", "mailto", "blob", "file", "about"];
    const ENDS = [":alert(1)", "://a.example/%0aalert(1)", ":text/html,<script>alert(1)</script>"];
    const bad: string[] = [];
    let count = 0;
    for (let round = 0; round < 400; round++) {
      const all = Array.from({ length: 6 }, () => {
        const name = [...pick(NAMES)]
          .map((letter) => (next(3) === 0 ? letter.toUpperCase() : letter))
          .map((letter) => (next(12) === 0 ? pick([...SIGNS, ...MORE]) + letter : letter));
        const start = next(3) === 0 ? pick([...SIGNS, ...MORE]) : "";
        return start + name.join("") + (next(5) === 0 ? pick(SIGNS) : "") + pick(ENDS);
      });
      app.set({
        note: words(...all.map((to) => link("x ", to)), bold(link("y", all[0] ?? ""))),
        lines: all.map((to, id) => ({ id, says: marked(`[x](${to}) ${to}`) })),
      });
      for (const one of document.querySelectorAll<HTMLAnchorElement>("#app a[href]")) {
        count += 1;
        // Where there is nothing before the colon, the browser itself can't make an address of it, and goes nowhere.
        if (!["http:", "https:", "mailto:", "tel:", ":"].includes(one.protocol)) {
          bad.push(`${one.protocol} from ${JSON.stringify(one.getAttribute("href"))}`);
        }
      }
    }
    return { bad, count };
  });
  expect(found.bad).toEqual([]);
  expect(found.count).toBeGreaterThan(300);
});

test("a page that a build has written leads where code says by now, and nobody writes the rest of it anew", async ({
  page,
}) => {
  await page.evaluate(() => {
    const { app } = window as unknown as Shown;
    app.write();
    const { words, link } = app.make;
    app.set({ heading: words("All about ", link("the picnic", "/plans/9")) });
  });
  const picnic = linkTo(page, "the picnic");
  await expect(picnic).toHaveAttribute("href", "/plans/7");
  const before = await picnic.elementHandle();
  await picnic.focus();
  await play(page);
  await expect(picnic).toHaveAttribute("href", "/plans/9");
  await expect(picnic).toBeFocused();
  expect(await picnic.evaluate((one, other) => one === other, before)).toBe(true);
});

for (const tag of ["b", "font"]) {
  test(`what an extension has made of the words before our code came stays, with <${tag}>`, async ({
    page,
  }) => {
    await page.evaluate((name) => {
      const { app } = window as unknown as Shown;
      app.write();
      const text = [...document.querySelectorAll("#app p")].find(
        ({ textContent }) => textContent === "Nothing new",
      );
      if (text) {
        text.innerHTML = `<${name}>Not</${name}>hing <${name}>ne</${name}>w`;
      }
    }, tag);
    await play(page, { isPlain: true });
    const text = page.locator("#app p", { hasText: "Nothing new" });
    expect(await text.innerHTML()).toBe(`<${tag}>Not</${tag}>hing <${tag}>ne</${tag}>w`);
  });
}

test("in colors of somebody's own and on paper, one still sees that it's a link", async ({
  page,
}) => {
  await play(page, { look: "bare", isPlain: true });
  const [plan, asked] = [
    page.locator("#app a", { hasText: "the plan" }),
    page.getByRole("button", { name: "asked" }),
  ];
  const lineOf = (link: Locator): Promise<string> =>
    link.evaluate((one) => getComputedStyle(one).textDecorationLine);
  expect(await lineOf(plan)).toBe("none");
  await page.emulateMedia({ media: "print" });
  expect([await lineOf(plan), await lineOf(asked)]).toEqual(["underline", "underline"]);
  await page.emulateMedia({ media: null, forcedColors: "active" });
  expect([await lineOf(plan), await lineOf(asked)]).toEqual(["underline", "underline"]);
  const colors = await page.evaluate(() => {
    const probe = document.createElement("i");
    probe.style.color = "LinkText";
    document.body.append(probe);
    const all = [probe, ...document.querySelectorAll("#app a")].map(
      (one) => getComputedStyle(one).color,
    );
    probe.remove();
    return new Set(all).size;
  });
  expect(colors).toBe(1);
});
