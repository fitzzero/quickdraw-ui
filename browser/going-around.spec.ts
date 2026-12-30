// What stands around a page: the window that gets another width, what all pages share, another page in the place of one, the title in
// a tab that nobody looks at, and another look.
import { expect, type Page, test } from "playwright/test";
import { APP, Going, going } from "./going";
import { colorsAt } from "./pictures";
import { nothingFor, quiet } from "./waits";

test.use({ viewport: { width: 900, height: 600 } });

const [desk, phone] = [
  { width: 900, height: 600 },
  { width: 500, height: 700 },
];

going("a window that gets wider keeps what somebody has typed, opened and focused", async (app) => {
  const { page } = app;
  await page.setViewportSize(phone);
  await app.link("Our week").click();
  await app.button("The week after").click();
  await app.isAt("Week 2", "/week?at=2");
  const [note, weeks] = [app.field("A note"), app.button("The week before")];
  /** On a desk, the weeks stand beside the meals, and on a phone below them. */
  const isBeside = async (): Promise<boolean> =>
    (await app.topOf(weeks)) < (await app.topOf(note)) + 40;
  await app.button("More").click();
  await expect(page.getByText("Soup on Monday")).toBeVisible();
  await note.pressSequentially("Two guests");
  expect(await isBeside()).toBe(false);
  for (const [size, is] of [
    [desk, true],
    [phone, false],
    [desk, true],
  ] as const) {
    await page.setViewportSize(size);
    await expect.poll(isBeside).toBe(is);
    await expect(note).toHaveValue(/^Two guests/);
    await expect(note).toBeFocused();
    await expect(page.getByText("Soup on Monday")).toBeVisible();
    await page.keyboard.type("!");
  }
  await expect(note).toHaveValue("Two guests!!!");
  await app.isAt("Week 2", "/week?at=2");
});

going("what all pages share stays from one to the next", async (app) => {
  const { page } = app;
  const who = page.getByText("Ada", { exact: true });
  await app.button("Guests").click();
  await expect(who).toBeVisible();
  await app.link("Our week").click();
  await app.isAt("Week 1", "/week");
  await expect(who).toBeVisible();
  await page.goBack();
  await expect(who).toBeVisible();
  // Also when something else than a page changes it, such as a line to the server.
  await app.call(({ app: own }) => own.set(() => ({ me: "Ben" })));
  await expect(page.getByText("Ben", { exact: true })).toBeVisible();
  await app.link("Our week").click();
  await expect(page).toHaveTitle("The week of BEN");
});

going(
  "whoever isn't signed in sees another page at the same address, and then all that was there",
  async (app) => {
    const { page } = app;
    const setMe = (me: string | null): Promise<void> =>
      page.evaluate((to) => {
        const { app: own } = window as unknown as {
          app: { set: (change: () => { me: string | null }) => void };
        };
        own.set(() => ({ me: to }));
      }, me);
    await app.link("Our week").click();
    await app.button("The week after").click();
    const note = app.field("A note");
    await note.fill("Two guests");
    await setMe(null);
    await app.isAt("Sign in to see your week", "/week?at=2");
    await expect(page).toHaveTitle("Sign in");
    await expect(app.title("Sign in to see your week")).toBeFocused();
    await expect(note).toHaveCount(0);
    await setMe("Ben");
    await app.isAt("Week 2", "/week?at=2");
    await expect(page).toHaveTitle("The week of BEN");
    await expect(note).toHaveValue("Two guests");
    // They are right where they were.
    await expect(note).toBeFocused();
    // Who comes there without being signed in, gets it at once, and Back leads out of it as from any page.
    await page.goBack();
    await setMe(null);
    await page.goBack();
    await app.isAt("What do we eat tonight?", "/");
    await app.link("Our week").click();
    await app.isAt("Sign in to see your week", "/week");
    await page.goBack();
    await app.isAt("What do we eat tonight?", "/");
  },
);

going(
  "a page that isn't there after all says so at its address, and so does one that nobody has",
  async (app) => {
    const { page } = app;
    // The server says it only once it's asked, and the page is there by then.
    await app.isAt("There is nothing here", "/dish/99");
    await app.link("Dish 1").click();
    await app.isAt("Dish 1", "/dish/1");
    await page.goto(`${APP}/no/such/page`);
    await app.isAt("There is nothing here", "/no/such/page");
    await expect(page).toHaveTitle("Not found");
    await app.link("Dishes").click();
    await app.isAt("What do we eat tonight?", "/");
    await page.goBack();
    await app.isAt("There is nothing here", "/no/such/page");
  },
  "/dish/99",
  "Not found",
);

/** Nobody looks at this tab from here on: the browser draws no pictures of it. Or somebody does again. */
const hide = (page: Page, isHidden: boolean): Promise<void> =>
  page.evaluate((is) => {
    const own = window as unknown as { draws?: typeof requestAnimationFrame };
    own.draws ??= window.requestAnimationFrame;
    window.requestAnimationFrame = is ? () => 0 : own.draws;
    Object.defineProperty(document, "hidden", { configurable: true, value: is });
    document.dispatchEvent(new Event("visibilitychange"));
  }, isHidden);
going("a tab that nobody looks at has the right title, also when that comes later", async (app) => {
  const { page } = app;
  const letGo = app.hold("/api/dish/5");
  await app.link("Dish 5").click();
  await expect(page).toHaveTitle("A dish");
  await hide(page, true);
  // Until then, the browser may still write down where somebody is, and that looks at the page as well.
  await nothingFor(page, 700);
  letGo();
  await expect(page).toHaveTitle("Dish 5");
  await app.link("Our week").evaluate((link: HTMLElement) => link.click());
  await expect(page).toHaveTitle("The week of ADA");
  // What stands in the place of a page has a title as well.
  await app.call(({ app: own }) => own.set(() => ({ me: null })));
  await expect(page).toHaveTitle("Sign in");
  await hide(page, false);
  await app.isAt("Sign in to see your week", "/week");
});

/** How often the page that is there puts on a look from now on. Each time, it gets style sheets of its own. */
async function countLooks(page: Page): Promise<() => Promise<number>> {
  const counts = await page.evaluateHandle(() => {
    const all = { times: 0 };
    const isLook = (one: Node): boolean =>
      one instanceof HTMLStyleElement && one.hasAttribute("data-colors");
    new MutationObserver((changes) => {
      all.times += Number(changes.some(({ addedNodes }) => [...addedNodes].some(isLook)));
    }).observe(document.head, { childList: true });
    return all;
  });
  return async () => (await counts.jsonValue()).times;
}
/** Whether it's dark in the corner of the page. */
async function isDark(page: Page): Promise<boolean> {
  await quiet(page);
  const [color = ""] = await colorsAt(page, await page.screenshot(), [[2, 598]]);
  return Number.parseInt(color.slice(1, 3), 16) < 128;
}
going("another look comes out of what the pages share, and is put on once", async (app) => {
  const { page } = app;
  const looks = await countLooks(page);
  const setNight = (isNight: boolean): Promise<void> =>
    isNight
      ? app.call(({ app: own }) => own.set(() => ({ isNight: true })))
      : app.call(({ app: own }) => own.set(() => ({ isNight: false })));
  expect(await isDark(page)).toBe(false);
  await setNight(true);
  await expect.poll(() => isDark(page)).toBe(true);
  // What else is different has nothing to do with the look.
  await app.button("Guests").click();
  await expect(page.getByText("Ada", { exact: true })).toBeVisible();
  expect(await looks()).toBe(1);
  await app.link("Our week").click();
  await app.isAt("Week 1", "/week");
  expect(await isDark(page)).toBe(true);
  await setNight(false);
  await expect.poll(() => isDark(page)).toBe(false);
});
going("whoever puts on a look by hand keeps it, until the pages say another one", async (app) => {
  const { page } = app;
  const looks = await countLooks(page);
  await app.call(({ playing, NIGHT }) => playing.wear(NIGHT, { from: [450, 300] }));
  await expect.poll(() => isDark(page)).toBe(true);
  // Something else changes, and nobody takes the look off for that.
  await app.button("Guests").click();
  await expect(page.getByText("Ada", { exact: true })).toBeVisible();
  expect(await isDark(page)).toBe(true);
  // By now, the pages say the same as somebody has put on before. So it doesn't come twice.
  await app.call(({ app: own }) => own.set(() => ({ isNight: true })));
  await app.button("Guests").click();
  await expect(page.getByText("Ada", { exact: true })).toBeHidden();
  expect(await looks()).toBe(1);
  await app.link("Our week").click();
  await app.isAt("Week 1", "/week");
  expect(await isDark(page)).toBe(true);
});

test("whoever closes the app leaves its page, and nothing of it listens any more", async ({
  page,
}) => {
  const app = await Going.open(page);
  await app.field("Find a dish").fill("Dish 2");
  app.does = () => "away";
  await app.call(({ app: own }) => own.reload());
  await expect(page.getByText("Going to")).toBeVisible();
  // Not only once somebody rests.
  await app.call(({ playing }) => playing.close());
  await expect(page).toHaveURL(`${APP}/?find=Dish+2`);
  app.does = () => undefined;
  // It would have asked again after two seconds.
  await nothingFor(page, 2500);
  expect(app.loads).toBe(0);
  expect(await page.evaluate(() => history.scrollRestoration)).toBe("auto");
  await app.link("Our week").click();
  await expect(page).toHaveTitle("The week of ADA");
  // Its links are the browser's again.
  expect(app.loads).toBe(1);
  expect(app.mistakes).toEqual([]);
});
