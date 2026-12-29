// What it costs when something fails that a page relies on: that moment, and never the page.
import { expect, type Page, test } from "playwright/test";
import type { App, State } from "./fails-app";
import { runApp } from "./run-app";

const set = (page: Page, change: object): Promise<void> =>
  page.evaluate(
    (next) => (window as unknown as { app: App }).app.set(() => next as Partial<State>),
    change,
  );
const topOf = async (page: Page, name: string): Promise<number> =>
  Math.round((await page.getByText(name, { exact: true }).boundingBox())?.y ?? 0);

/** Two rows are on their way past each other. The clock stands still, and the test says when it goes on. */
async function onTheWay(page: Page): Promise<readonly [first: number, second: number]> {
  await page.clock.install();
  await runApp(page, "fails-app.ts", [400, 300], false);
  await page.clock.runFor(500);
  await page.clock.pauseAt(new Date(Date.now() + 60_000));
  await page.clock.runFor(500);
  const [first, second] = [await topOf(page, "Ada"), await topOf(page, "Ben")];
  await set(page, { people: ["Ben", "Ada"] });
  await page.clock.runFor(80);
  const between = await topOf(page, "Ada");
  expect([between > first, between < second]).toEqual([true, true]);
  return [first, second];
}

test("a page goes on when its app's own show has failed once, also with what was on its way", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", ({ message }) => errors.push(message));
  const [first, second] = await onTheWay(page);
  await set(page, { boss: null });
  await page.clock.runFor(1000);
  expect(errors).toEqual(["Nobody leads the team"]);
  await expect(page.getByText("Cleo", { exact: true })).toBeVisible();
  expect([await topOf(page, "Ben"), await topOf(page, "Ada")]).toEqual([first, second]);
  await set(page, { boss: "Dan" });
  await page.clock.runFor(50);
  await expect(page.getByText("Dan", { exact: true })).toBeVisible();
  expect(errors).toHaveLength(1);
});

test("an item that is none costs its own row, and the next ones are all there again", async ({
  page,
}) => {
  page.on("pageerror", (error) => expect.soft(error.stack).toBeUndefined());
  await onTheWay(page);
  await set(page, { boss: "Dan", people: [null, "Ben"] });
  await page.clock.runFor(1000);
  await expect(page.getByText("Dan", { exact: true })).toBeVisible();
  await expect(page.getByText("Ben", { exact: true })).toBeVisible();
  await set(page, { boss: "Eve", people: ["Ada", "Ben", "Fay"] });
  await page.clock.runFor(1000);
  for (const name of ["Eve", "Ada", "Ben", "Fay"]) {
    await expect(page.getByText(name, { exact: true })).toBeVisible();
  }
});

test("the next change gets a frame, whatever has failed in the last one", async ({ page }) => {
  await onTheWay(page);
  // The browser itself says no, for once, while the page takes the new words.
  await page.evaluate(() => {
    const { prototype } = CharacterData;
    const { get, set: write } = Object.getOwnPropertyDescriptor(
      prototype,
      "data",
    ) as Required<PropertyDescriptor>;
    const put = (next: (words: string) => void): object =>
      Object.defineProperty(prototype, "data", { configurable: true, get, set: next });
    put(() => {
      put(write);
      throw new Error("For once, no");
    });
  });
  await set(page, { boss: "Dan" });
  await expect(page.clock.runFor(50)).rejects.toThrow("For once, no");
  await set(page, { boss: "Eve" });
  await page.clock.runFor(1000);
  await expect(page.getByText("Eve", { exact: true })).toBeVisible();
});
