// What can go wrong on the way to a page: a slow line, two presses at once, a deploy that takes the files away, a server that is gone
// for a while, and a mistake in the code. Whatever it is, the page before it stays until the next one is there.
import { expect, test } from "playwright/test";
import { APP, Going, going } from "./going";
import { focus, nothingFor } from "./waits";

test.use({ viewport: { width: 900, height: 600 } });

going("the last press counts, however long each page takes", async (app) => {
  const { page } = app;
  const [letDish, letWeek] = [app.hold("/dish-"), app.hold("/week-")];
  await app.link("Dish 5").click();
  await app.link("Our week").click();
  await expect.poll(() => app.times("/week-")).toBe(1);
  letDish();
  await expect.poll(() => app.times("/dish-")).toBe(1);
  await expect(page).toHaveURL(`${APP}/`);
  letWeek();
  await app.isAt("Week 1", "/week");
  // The first one has come by now, and nobody has been there.
  await page.goBack();
  await app.isAt("What do we eat tonight?", "/");
  expect(app.loads).toBe(0);
});

going(
  "while a page is on its way, the one before it works, and says so after a second",
  async (app) => {
    const { page } = app;
    const letGo = app.hold("/week-");
    const waits = page.getByText("Going to /week");
    await app.link("Our week").click();
    await app.field("Find a dish").fill("Dish 2");
    await expect(app.link("Dish 3")).toHaveCount(0);
    await expect(waits).toBeVisible();
    await app.title("What do we eat tonight?").waitFor();
    expect(new URL(page.url()).pathname).toBe("/");
    await expect(page).toHaveTitle("Dishes");
    letGo();
    await app.isAt("Week 1", "/week");
    await expect(waits).toBeHidden();
    await page.goBack();
    // All that they have done meanwhile belongs to that page.
    await expect(app.field("Find a dish")).toHaveValue("Dish 2");
    await expect(waits).toBeHidden();
  },
);

going("whoever goes back while a page is on its way doesn't get there any more", async (app) => {
  const { page } = app;
  await app.link("Our week").click();
  await app.isAt("Week 1", "/week");
  const letGo = app.hold("/dish-");
  await app.link("Dish 1").click();
  await expect.poll(() => app.times("/dish-")).toBe(1);
  await page.goBack();
  await app.isAt("What do we eat tonight?", "/");
  letGo();
  await nothingFor(page, 300);
  await app.isAt("What do we eat tonight?", "/");
  await expect(page).toHaveTitle("Dishes");
});

for (const [name, near] of [
  ["the mouse", (app: Going) => app.link("Our week").hover()],
  ["the focus", (app: Going) => focus(app.link("Our week"))],
  [
    "a finger",
    (app: Going) => app.link("Our week").dispatchEvent("pointerover", { pointerType: "touch" }),
  ],
] as const) {
  going(`the code of a page comes when ${name} is on its link, and once`, async (app) => {
    expect(app.times("/week-")).toBe(0);
    await near(app);
    await expect.poll(() => app.times("/week-")).toBe(1);
    await app.link("Our week").click();
    await app.isAt("Week 1", "/week");
    await app.page.goBack();
    await app.link("Our week").click();
    await app.isAt("Week 1", "/week");
    expect(app.times("/week-")).toBe(1);
  });
}

for (const [name, does] of [
  ["there is no such file", "gone"],
  ["the server sends its HTML for it", "html"],
] as const) {
  going(`after a deploy, a page is loaded for real, and once: ${name}`, async (app) => {
    const { page } = app;
    app.does = (path) => (path.startsWith("/v1/") ? does : undefined);
    app.deploy();
    await app.link("Our week").click();
    await app.isLoadedAt("Week 1", "/week");
    expect(app.loads).toBe(1);
    await page.goBack();
    await app.isAt("What do we eat tonight?", "/");
    // The one before it was from the first version, and all of it is from the second one by now.
    await app.link("Dish 5").click();
    await app.isAt("Dish 5", "/dish/5");
    expect(app.loads).toBeLessThanOrEqual(2);
  });
}

going(
  "while the server is away, the page before stays, and then the next one is there",
  async (app) => {
    const { page } = app;
    app.does = () => "away";
    await app.link("Our week").click();
    await expect(page.getByText("Going to /week")).toBeVisible();
    // Whoever stands in front of the server is back first.
    app.does = () => "broken";
    const asked = app.times("/week");
    await expect.poll(() => app.times("/week")).toBeGreaterThan(asked);
    await app.title("What do we eat tonight?").waitFor();
    expect(app.loads).toBe(0);
    app.does = () => undefined;
    await app.isLoadedAt("Week 1", "/week");
    expect(app.loads).toBe(1);
  },
);

going("whoever goes elsewhere while the server is away isn't brought there later", async (app) => {
  const { page } = app;
  await app.link("Dish 5").click();
  await app.isAt("Dish 5", "/dish/5");
  app.does = (path) => (path.includes("week") ? "away" : undefined);
  await app.link("Our week").click();
  await expect(page.getByText("Going to /week")).toBeVisible();
  await app.link("Dishes").click();
  await app.isAt("What do we eat tonight?", "/");
  await expect(page.getByText("Going to")).toBeHidden();
  app.does = () => undefined;
  // It would have asked again after two seconds.
  await nothingFor(page, 2500);
  await app.isAt("What do we eat tonight?", "/");
  expect(app.loads).toBe(0);
});

test("a page that is opened during a deploy gets well by itself", async ({ page }) => {
  const app = new Going(page);
  await app.serve();
  let isWhole = false;
  app.does = (path) => (!isWhole && path.includes("/week-") ? "gone" : undefined);
  await page.goto(`${APP}/week`);
  // Nobody sees an empty page: what stands in the HTML stays.
  await expect.poll(() => app.times("/week-")).toBe(1);
  await expect(page.getByText("One moment")).toBeVisible();
  isWhole = true;
  await app.isLoadedAt("Week 1", "/week");
  expect(app.loads).toBe(2);
  expect(app.mistakes).toEqual([]);
});

test("a mistake in the code of a page keeps that one away, and nothing is loaded again", async ({
  page,
}) => {
  const app = await Going.open(page);
  for (const [go, mistake] of [
    [() => app.link("A broken one").click(), "Somebody has made a mistake"],
    [() => app.link("A wrong one").click(), "Nobody can show this"],
    [() => app.call(({ app: own }) => own.go("/early")), "Do it on a press, or in `follow`"],
  ] as const) {
    app.mistakes.length = 0;
    await go();
    await expect.poll(() => app.mistakes.join()).toContain(mistake);
    // Right after that, one goes on as if nothing had been.
    await app.isAt("What do we eat tonight?", "/");
    await expect(page).toHaveTitle("Dishes");
    await app.link("Our week").click();
    await app.isAt("Week 1", "/week");
    await page.goBack();
    await app.isAt("What do we eat tonight?", "/");
  }
  // As the first page, it leaves what stands in the HTML, and says to the app what is wrong.
  app.mistakes.length = 0;
  app.loads = 0;
  await page.goto(`${APP}/broken`);
  await expect.poll(() => app.mistakes.join()).toContain("Somebody has made a mistake");
  await nothingFor(page, 2500);
  await expect(page.getByText("One moment")).toBeVisible();
  expect(app.loads).toBe(1);
});

test("nobody waits any more for a slow page once it has a mistake", async ({ page }) => {
  const app = await Going.open(page);
  for (const [path, link] of [
    ["/broken", "A broken one"],
    ["/wrong", "A wrong one"],
  ] as const) {
    const letGo = app.hold(`${path}-`);
    await app.link(link).click();
    await expect(page.getByText(`Going to ${path}`)).toBeVisible();
    app.mistakes.length = 0;
    letGo();
    await expect.poll(() => app.mistakes.length).toBe(1);
    await expect(page.getByText("Going to")).toBeHidden();
    await app.isAt("What do we eat tonight?", "/");
  }
});

going(
  "a page in the place of another one leaves no way back, also when it's loaded for real",
  async (app) => {
    const { page } = app;
    await app.link("Dish 5").click();
    await app.isAt("Dish 5", "/dish/5");
    const steps = await page.evaluate(() => history.length);
    app.does = (path) => (path.startsWith("/v1/") ? "gone" : undefined);
    app.deploy();
    await app.call(({ app: own }) => own.replace("/week"));
    await app.isLoadedAt("Week 1", "/week");
    expect(app.loads).toBe(1);
    expect(await page.evaluate(() => history.length)).toBe(steps);
    await page.goBack();
    await app.isAt("What do we eat tonight?", "/");
  },
);

test("a page that is loaded for real on purpose waits for the server as well", async ({ page }) => {
  const app = await Going.open(page, "/week?at=2", "The week of ADA");
  app.does = () => "away";
  await app.call(({ app: own }) => own.reload());
  await expect(page.getByText("Going to /week?at=2")).toBeVisible();
  expect(app.loads).toBe(0);
  const loaded = page.waitForEvent("load");
  app.does = () => undefined;
  await loaded;
  await app.isAt("Week 2", "/week?at=2");
  expect(app.loads).toBe(1);
});
