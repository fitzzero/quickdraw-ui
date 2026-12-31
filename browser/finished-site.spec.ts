// An app with several pages, once it's finished and in its own server (`serve`): what a browser asks for and what it keeps, who may run
// something on its pages, and what somebody sees who comes in the middle of a deploy.
import { expect, type Page, test } from "playwright/test";
import { Reader } from "./develop";
import { Copy, GOING } from "./develop-copy";
import { isMissing, type Sends, Site, soundOf, versionIn } from "./finished-site";
import { PATIENT, stops } from "./waits";

test.use({ viewport: { width: 900, height: 600 } });

/** What the first page says in the second version. */
const [TONIGHT, TOMORROW] = ["What do we eat tonight?", "What do we eat tomorrow?"];
/** Some of its pages, each with its title in the browser's tab before any script runs, and with its heading. */
const PAGES = [
  ["/", "Dishes", TONIGHT],
  ["/dish/1", "A dish", "Dish 1"],
  ["/week", "The week of ADA", "Week 1"],
  ["/nowhere", "Not found", "There is nothing here"],
] as const;

const copy = new Copy(GOING);
let [first, second]: readonly Sends[] = [];
test.beforeAll(async () => {
  copy.write("public/sound.wav", soundOf(60));
  await copy.build();
  first = versionIn(copy.folder);
  copy.save("src/drawing.ts", TONIGHT, TOMORROW);
  await copy.build();
  second = versionIn(copy.folder);
});
test.afterAll(() => copy.end());

let site: Site;
let reader: Reader;
test.beforeEach(async ({ page }) => {
  site = new Site(first as Sends);
  await site.start();
  reader = new Reader(page);
});
test.afterEach(() => site.stop());
/** What draws the page has come as well. */
const isDrawn = (page: Page): Promise<void> => expect(page.locator("canvas").first()).toBeVisible();
const isFile = (path: string): boolean => path.startsWith("/assets/");
const isAsked = (path: string) => () => site.asked.filter((one) => one === path).length;

test("each page names all code that it begins with, and a browser asks for each file once", async ({
  browser,
}) => {
  const later = new Set<string>();
  for (const [path, , heading] of PAGES) {
    // Somebody who has never been here.
    const page = await browser.newPage();
    site.asked.length = 0;
    const html = (await (await page.goto(site.address + path))?.text()) ?? "";
    await expect(new Reader(page).title(heading)).toBeVisible();
    await isDrawn(page);
    const asked = site.asked.filter(isFile);
    const named = Array.from(html.matchAll(/"(\/assets\/[^"]+)"/g), ([, file]) => file);
    expect(asked, path).toEqual([...new Set(asked)]);
    expect(asked, path).toEqual(expect.arrayContaining(named));
    later.add(
      asked
        .filter((file) => !named.includes(file))
        .sort()
        .join(),
    );
    await page.close();
  }
  // Behind each page comes what draws, and nothing else.
  expect([...later]).toHaveLength(1);
});
test("whoever comes a second time loads only the page, and each new version at once", async ({
  page,
}) => {
  const visit = async (question: string): Promise<void> => {
    for (const [path, heading] of [["/", question] as const, ["/dish/1", "Dish 1"] as const]) {
      await page.goto(site.address + path);
      await expect(reader.title(heading)).toBeVisible();
      await isDrawn(page);
    }
  };
  await visit(TONIGHT);
  expect(site.asked.filter(isFile).length).toBeGreaterThan(5);
  site.asked.length = 0;
  // In the same tab, because Safari's engine shares nothing between two of them here.
  await visit(TONIGHT);
  expect(site.asked).toEqual(["/", "/dish/1", "/api/dish/1"]);
  site.deploy(second as Sends);
  await visit(TOMORROW);
});
test("whoever comes in the middle of a deploy gets the page by itself, and nothing of that stays", async ({
  page,
}) => {
  site.deploy(second as Sends);
  site.files = isMissing;
  await page.goto(`${site.address}/dish/1`);
  await expect(page).toHaveTitle("A dish");
  await expect.poll(isAsked("/dish/1"), PATIENT).toBeGreaterThan(2);
  await expect(reader.title("Dish 1")).toHaveCount(0);
  expect(reader.loads).toBe(1);
  site.deploy(second as Sends);
  await expect(reader.title("Dish 1")).toBeVisible(PATIENT);
  await isDrawn(page);
  // Somebody else has kept nothing wrong from before either: the browser has these files for good now.
  site.files = isMissing;
  await page.goto(`${site.address}/dish/2`);
  await expect(reader.title("Dish 2")).toBeVisible();
  expect(reader.loads).toBe(3);
});
test("so does whoever is there already, and goes to a page whose code comes then", async ({
  page,
}) => {
  await page.goto(site.address);
  await isDrawn(page);
  site.files = isMissing;
  await reader.link("Our week").click();
  await expect.poll(isAsked("/week"), PATIENT).toBeGreaterThan(3);
  // One sees the week already, because it stands in the HTML. But nothing runs there yet.
  await expect(reader.title("Week 1")).toBeVisible();
  await expect(page.locator("#app")).toHaveClass(/still/);
  site.deploy(first as Sends);
  await expect(page.locator("#app")).not.toHaveClass(/still/, PATIENT);
  await expect(reader.title("Week 1")).toBeVisible();
  expect(reader.loads).toBe(3);
});
test("with the old version open, the next page is the new one, and the way back leads to where one was", async ({
  page,
}) => {
  await page.goto(site.address);
  await isDrawn(page);
  const [list, dish] = [
    page.getByRole("group", { name: "Dishes", exact: true }),
    reader.link("Dish 30"),
  ];
  const top = async (): Promise<number> => Math.round((await dish.boundingBox())?.y ?? Number.NaN);
  await dish.scrollIntoViewIfNeeded();
  await stops(list);
  const before = await top();
  site.deploy(second as Sends);
  await reader.link("Our week").click();
  await expect(reader.title("Week 1")).toBeVisible();
  expect([reader.loads, new URL(page.url()).pathname]).toEqual([2, "/week"]);
  await page.goBack();
  await expect(page.getByRole("heading", { name: "What do we eat" })).toBeVisible();
  await expect.poll(top).toBe(before);
  await page.goto(site.address);
  await expect(reader.title(TOMORROW)).toBeVisible();
});
test("no page stops anything of its own, and what somebody sneaks in never runs", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const all: string[] = [];
    Object.assign(window, { stopped: all });
    addEventListener("securitypolicyviolation", ({ blockedURI }) => all.push(blockedURI));
  });
  const stopped = (): Promise<unknown> =>
    page.evaluate(() => (window as unknown as { stopped: string[] }).stopped);
  for (const [path, , heading] of PAGES) {
    await page.goto(site.address + path);
    await expect(reader.title(heading)).toBeVisible();
    await isDrawn(page);
    expect(await stopped(), path).toEqual([]);
  }
  await page.route("**/week", async (route) => {
    const answer = await route.fetch();
    const more = `<script>window.sneaked = "a script"</script><img src="/none.png" onerror="window.sneaked = 'a word'">`;
    await route.fulfill({
      response: answer,
      body: (await answer.text()).replace("</body>", () => `${more}</body>`),
    });
  });
  await page.goto(`${site.address}/week`);
  await expect(reader.title("Week 1")).toBeVisible();
  await expect.poll(stopped).toEqual(["inline", "inline"]);
  expect(await page.evaluate(() => "sneaked" in window)).toBe(false);
});
test("a page says what it's called before any script, also where none ever runs", async ({
  browser,
}) => {
  const page = await browser.newPage({ javaScriptEnabled: false });
  for (const [path, title] of PAGES) {
    await page.goto(site.address + path);
    await expect(page).toHaveTitle(title);
  }
  await page.close();
});
test("an address that nobody has is the app's own page with 404, and each page has one address", async ({
  page,
}) => {
  const wrong = await page.goto(`${site.address}/nowhere/at/all`);
  await expect(reader.title("There is nothing here")).toBeVisible();
  const dish = await page.goto(`${site.address}/dish/7/`);
  await expect(reader.title("Dish 7")).toBeVisible();
  expect([wrong?.status(), dish?.status(), page.url()]).toEqual([
    404,
    200,
    `${site.address}/dish/7`,
  ]);
});
test("one can listen to a long sound from any place on", async ({ page }) => {
  await page.goto(site.address);
  const [length, at] = await page.evaluate(async () => {
    const sound = new Audio("/sound.wav");
    const until = (name: string): Promise<unknown> =>
      new Promise((then) => {
        sound.addEventListener(name, then, { once: true });
      });
    // Without a hand on the page, a browser only plays what nobody hears.
    sound.muted = true;
    await until("loadedmetadata");
    // That's so far away that no browser waits until the first line gets there.
    sound.currentTime = 50;
    await until("seeked");
    await sound.play();
    while (sound.currentTime < 50.2) {
      await until("timeupdate");
    }
    return [sound.duration, sound.currentTime] as const;
  });
  expect(length).toBeCloseTo(60, 0);
  expect(at).toBeGreaterThan(50);
});
