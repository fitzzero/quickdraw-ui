// Words that stand out in a text, on a page that runs: how they come, change and go, and what one does with them. Where the engine draws
// them, marks-picture.spec.ts looks at.
import { expect, type Locator, type Page, test } from "playwright/test";
import type { App, State } from "./marks-app";
import { runApp } from "./run-app";
import { WAYS } from "./translating";
import { quiet } from "./waits";

type Shown = Window & { app: App };
type How = Parameters<App["play"]>[0];
const [WIDE, HIGH] = [400, 1080];
test.use({ viewport: { width: WIDE, height: HIGH } });
test.beforeEach(async ({ page }) => {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
  await runApp(page, "marks-app.ts", [WIDE, HIGH], true);
});

async function play(page: Page, how: How = {}): Promise<void> {
  await page.evaluate((to) => (window as unknown as Shown).app.play(to), how);
  if (!how?.isPlain) {
    await expect(page.locator("canvas")).toBeVisible();
  }
  await quiet(page);
}
const set = (page: Page, change: Partial<State>): Promise<void> =>
  page.evaluate((to) => (window as unknown as Shown).app.set(to), change);
/** The words of the messages, as HTML. */
const messages = (page: Page): Locator => page.getByRole("listitem").locator("p,span");
const htmlOf = (page: Page): Promise<readonly string[]> =>
  messages(page).evaluateAll((all) => all.map((one) => one.innerHTML));
/** What `watch` says. */
const said = (page: Page): Promise<readonly string[]> =>
  page.evaluate(() => (window as unknown as Shown).app.said);

for (const isPlain of [false, true]) {
  const who = isPlain ? "the browser" : "the engine";
  test(`an answer that comes in bit by bit keeps what somebody has marked in it, where ${who} draws`, async ({
    page,
  }) => {
    await play(page, { isPlain });
    const sizes = await page.evaluate(async () => {
      const { app } = window as unknown as Shown;
      const { words, bold, code } = app.make;
      const line = (k: number): readonly (string | ReturnType<typeof words>)[] => [
        ...[`${k}. Somebody has to `, bold("bring the lamps"), " and run ", code("bun dev"), ". "],
      ];
      const above = Array.from({ length: 14 }, (_, k) => line(k)).flat();
      const show = async (
        ...more: readonly (string | ReturnType<typeof words>)[]
      ): Promise<void> => {
        app.set({ messages: [{ id: 1, says: words(...above, ...more) }] });
        await new Promise((then) => {
          requestAnimationFrame(() => setTimeout(then));
        });
      };
      await show();
      const [first, , second] = [
        ...document.querySelectorAll("[role=listitem] b,[role=listitem] code"),
      ];
      getSelection()?.setBaseAndExtent(first?.firstChild as Node, 6, second?.firstChild as Node, 5);
      app.drawnAnew();
      const all: number[] = [];
      const ANSWER = "Then all of them go ";
      for (let count = 1; count <= ANSWER.length; count++) {
        await show(ANSWER.slice(0, count));
        all.push(app.drawnAnew());
      }
      for (let count = 1; count <= 6; count++) {
        await show(ANSWER, bold("home at ten".slice(0, count)));
        all.push(app.drawnAnew());
      }
      await show(ANSWER, bold("home"), ".");
      return [...all, app.drawnAnew()];
    });
    expect(await page.evaluate(() => String(getSelection()))).toBe(
      "the lamps and run bun dev. 1. Somebody has to bring",
    );
    // Never more than one line of new letters. The whole answer has more than thirty.
    const [most, sum] = [Math.max(...sizes), sizes.reduce((all, one) => all + one, 0)];
    expect(most).toBeLessThan(WIDE * 30);
    expect(sum > 0).toBe(!isPlain);
    expect((await htmlOf(page))[0]).toMatch(/Then all of them go <b>home<\/b>\.$/);
    expect(await said(page)).toEqual([]);
  });
}

test("whatever comes after whatever, a page has the same HTML as one that is made anew", async ({
  page,
}) => {
  await play(page);
  const wrong = await page.evaluate(() => {
    const { app } = window as unknown as Shown;
    const { cut } = app.make;
    const SAYS = [
      "Whoever reads this reads all of it, <b>& none of it</b> twice.",
      "Two\n\nlines, and one more\n",
      "صباح الخير، سأحضر القهوة",
      "a",
      "",
    ];
    const wordsIn = (root: ParentNode): readonly string[] =>
      [...root.querySelectorAll("[role=listitem]")].map(
        (one) => one.firstElementChild?.innerHTML ?? "",
      );
    const found: string[] = [];
    for (let seed = 1; seed <= 150; seed++) {
      const ids = [1, 2, 3, 4, 5].filter((id) => (seed + id) % 4 > 0);
      app.set({
        messages: ids.map((id) => {
          const says = SAYS[(seed * id) % SAYS.length] ?? "";
          return { id, says: (seed + id) % 3 === 0 ? says : cut(says, seed * 7 + id) };
        }),
      });
      const anew = document.createElement("template");
      anew.innerHTML = app.html();
      const [now, wanted] = [wordsIn(document), wordsIn(anew.content)];
      if (now.length === 0 || now.join("|") !== wanted.join("|")) {
        found.push(`${seed}: ${now.join("|")} and not ${wanted.join("|")}`);
      }
    }
    return found;
  });
  expect(wrong).toEqual([]);
  expect(await said(page)).toEqual([]);
});

/** How many style sheets the page has, and how many of them say colors while the engine draws. */
const sheets = (page: Page): Promise<readonly [all: number, colored: number]> =>
  page.evaluate(() => {
    const all = [...document.querySelectorAll<HTMLStyleElement>("style[data-qd]")];
    const colored = all.filter((one) => one.dataset["colors"] !== undefined && !one.disabled);
    return [all.length, colored.length];
  });
test("the rules for such words come with the first of them, and only once", async ({ page }) => {
  const plain = { messages: [{ id: 1, says: "Nothing" }], heading: "Plan 7", intro: "Nothing" };
  await set(page, { ...plain, isBare: true });
  await play(page);
  const [before, colored] = await sheets(page);
  expect(colored).toBe(0);
  await expect(page.locator("#app :is(b,code)")).toHaveCount(0);
  for (const isBare of [false, true, false]) {
    await set(page, { isBare });
    await quiet(page);
    // The sizes, and the colors of both sides. While the engine draws, nobody sees those of the HTML.
    expect(await sheets(page)).toEqual([before + 3, 0]);
  }
  await page.evaluate(() => (window as unknown as Shown).app.wear("day"));
  await quiet(page);
  await expect(page.getByText("both lines")).toHaveCSS("font-weight", "700");
  expect(await sheets(page)).toEqual([before + 3 - 3, 0]);
});

test("nothing that a server sends gets into the page as HTML, whatever it looks like", async ({
  page,
}) => {
  await play(page);
  const html = "<img src=x onerror=alert(1)>";
  await page.evaluate((stranger) => {
    const { app } = window as unknown as Shown;
    const { words, bold } = app.make;
    // It says that it's one of ours, and no compiler looks at that.
    const like = { says: "hello", stretches: [{ says: "hello" }], html: stranger, kit: {} };
    const sent = JSON.parse(JSON.stringify(like)) as ReturnType<typeof words>;
    const all = [sent, words("See ", sent, bold(sent), "."), { says: sent } as unknown as string];
    app.set({
      ...{ heading: stranger, intro: sent },
      messages: all.map((says, id) => ({ id, says })),
    });
  }, html);
  await expect(page.locator("#app h1")).toHaveText(html);
  expect(await htmlOf(page)).toEqual(["hello", "See .", ""]);
  await expect(page.locator("#app").getByText("hello")).toHaveCount(2);
  await expect(page.locator("#app img")).toHaveCount(0);
  expect(await said(page)).toEqual([expect.stringContaining("its words are an object")]);
});

test("a page that a build has written goes on with its words, and nobody writes them once more", async ({
  page,
}) => {
  await page.evaluate(() => (window as unknown as Shown).app.write());
  const code = page.getByText("half", { exact: true });
  await expect(code).toHaveCSS("font-weight", "400");
  const before = await sheets(page);
  await page.evaluate(() => {
    const records: MutationRecord[] = [];
    const watching = new MutationObserver((some) => void records.push(...some));
    const what = { subtree: true, childList: true, characterData: true };
    watching.observe(document.querySelector("#app .b0") as Element, what);
    watching.observe(document.head, what);
    Object.assign(window, { writes: () => [...records, ...watching.takeRecords()].length });
  });
  await play(page, { isPlain: true });
  const writes = await page.evaluate(() =>
    (window as unknown as { writes: () => number }).writes(),
  );
  expect([writes, await sheets(page)]).toEqual([0, before]);
  expect(await said(page)).toEqual([]);
});

test("a page that gets another drawing keeps such words, and what stands in them", async ({
  page,
}) => {
  await play(page);
  const intro = page.getByText("Then tell everybody");
  const before = await intro.elementHandle();
  const html = await htmlOf(page);
  for (const isNew of [true, false]) {
    await page.evaluate(() => (window as unknown as Shown).app.redraw());
    await expect(page.getByText("This is new")).toHaveCount(isNew ? 1 : 0);
    expect(await intro.evaluate((one, other) => one === other, before)).toBe(true);
    expect(await htmlOf(page)).toEqual(html);
    await expect(page.locator("#app p", { hasText: "Then tell" })).toHaveText(
      "Run bun dev first. Then tell everybody, or nobody comes.",
    );
  }
  // What stands out there is no box, so nobody has taken it for one.
  await set(page, { intro: "Nothing any more" });
  await expect(page.getByText("Nothing any more")).toHaveCount(1);
  expect(await said(page)).toEqual([]);
});

test("a press on a word that stands out is one on its text, and so is a key", async ({ page }) => {
  await play(page);
  const presses = (): Promise<number> =>
    page.evaluate(() => (window as unknown as Shown).app.state().presses);
  await page.getByText("this one").click();
  expect(await presses()).toBe(1);
  // It's called by all of its words.
  const text = page.getByRole("button", { name: "Press this one", exact: true });
  await text.press("Enter");
  expect(await presses()).toBe(2);
});

for (const [how, translate] of Object.entries(WAYS)) {
  test(`they still stand out when somebody translates the page ${how}`, async ({ page }) => {
    await play(page);
    await page.evaluate(translate);
    await expect(page.locator("canvas")).toBeHidden();
    const bold = page.locator("#app h1 b");
    await expect(bold).toHaveText("«ready»");
    await expect(bold.locator(how.includes("elements") ? "font font" : "xpath=.")).toHaveCSS(
      "font-weight",
      "700",
    );
    // What the app says from then on comes with its own, and all else stays translated.
    await page.evaluate(() => {
      const { app } = window as unknown as Shown;
      const { words, code } = app.make;
      const [first, ...others] = app.state().messages;
      app.set({
        messages: [{ id: first?.id ?? 0, says: words("Run ", code("bun test")) }, ...others],
      });
    });
    expect((await htmlOf(page))[0]).toBe('Run <code translate="no">bun test</code>');
    // A command would be none any more, so no translator touches it.
    await expect(page.locator("#app h1 code")).toHaveText("dev");
    await expect(messages(page).nth(1)).toHaveText(/^«The address is »«https:.*»«, and nobody/);
    await expect(bold).toHaveText("«ready»");
    await expect(page.locator("canvas")).toBeHidden();
  });
}

test("in a theme of somebody's own, one still sees them", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  await play(page, { look: "loud", isPlain: true });
  const [bold, code] = [page.getByText("both lines"), page.getByText("their middle")];
  await expect(bold).toHaveCSS("font-weight", "800");
  await expect(bold).toHaveCSS("outline-style", "none");
  // Its ground is gone, as every fill is.
  await expect(code).toHaveCSS("outline-style", "solid");
  await expect(code).toHaveCSS("outline-width", "1px");
});
